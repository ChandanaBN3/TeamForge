const express = require("express");
const app = express();
const mongoose = require("mongoose");
const path = require("path");
const ejsMate = require("ejs-mate");
const Users = require("./models/user.js");
const Teams = require("./models/teams.js");
const JoinRequest = require("./models/joinRequest.js");
const joinRequestController = require("./controllers/joinRequestController.js");
const communityController = require("./controllers/communityController.js");
const { calculateReadinessScore, calculateAndSaveReadinessScore } = require("./utils/readinessScore.js");
const session = require("express-session");
const passport = require("passport");
const LocalStrategy = require("passport-local");

mongoUrl = 'mongodb://127.0.0.1:27017/TeamForge';

main()
    .then(() => {
        console.log("connected to DB");
    })
    .catch((err) => console.log(err));

async function main() {
  await mongoose.connect(mongoUrl);
}

app.set("view engine","ejs");
app.set("views",path.join(__dirname,"/views"));
app.use(express.urlencoded({ extended: true }));
// app.use(methodOverride('_method'));
app.engine('ejs', ejsMate);
app.use(express.static(path.join(__dirname,"public")));

app.use(session({
  secret: "teamforgeSecret",
  resave: false,
  saveUninitialized: false
}));

app.use(passport.initialize());
app.use(passport.session());

passport.use(
  new LocalStrategy(
    { usernameField: "email" },
    Users.authenticate()
  )
);

app.use(async (req, res, next) => {
  res.locals.currentUser = req.user;
  res.locals.isTeamOwner = false;
  if (req.user) {
    const owned = await Teams.findOne({ createdBy: req.user._id }).select("_id").lean();
    res.locals.isTeamOwner = !!owned;
  }
  next();
});

passport.serializeUser(Users.serializeUser());
passport.deserializeUser(Users.deserializeUser());


app.get("/teamforge", async (req, res) => {
    const allUsers = await Users.find({});
    const allTeamsRaw = await Teams.find({}).populate("members", "skills role availability").lean();
    const allTeams = [];
    for (const team of allTeamsRaw || []) {
        const t = { ...team, members: team.members || [], requiredSkills: team.requiredSkills || [] };
        if (t.readinessScore == null) {
            const { total } = calculateReadinessScore(t);
            t.readinessScore = total;
            calculateAndSaveReadinessScore(Teams, t._id).catch(() => {});
        }
        allTeams.push(t);
    }
    allTeams.sort((a, b) => (b.readinessScore ?? 0) - (a.readinessScore ?? 0));
    let pendingJoinTeamIds = [];
    if (req.user) {
        const pending = await JoinRequest.find({ user: req.user._id, status: "pending" }).select("team");
        pendingJoinTeamIds = pending.map(r => r.team.toString());
    }
    res.render("users/home.ejs", { allUsers, allTeams, pendingJoinTeamIds });
});


app.get("/signup", (req, res) => {
  res.render("users/signup.ejs");
});

app.post("/signup", async (req, res,next) => {
  try {
    const { name, email, password } = req.body;

    const newUser = new Users({ name, email, username: email });

    const registeredUser = await Users.register(newUser, password);

    req.login(registeredUser, (err) => {
      if (err) return next(err);
      res.redirect("/choices");
    });

  } catch (err) {
    console.log(err);
    res.send("Signup Error");
  }
});

app.get("/login", (req, res) => {
  res.render("users/login.ejs");
});

app.post("/login",
  passport.authenticate("local", {
    failureRedirect: "/login"
  }),
  (req, res) => {
    res.redirect("/teamforge");
  }
);

app.get("/logout", (req, res, next) => {
  req.logout(function(err) {
    if (err) { return next(err); }
    res.redirect("/teamforge");
  });
});

app.get("/choices", (req, res) => {
    res.render("users/choices.ejs");
});

app.get("/create-team", (req, res) => {
    if (!req.isAuthenticated()) {
        return res.redirect("/login");
    }
    res.render("users/createTeam.ejs");
});

app.post("/create-team", async (req, res) => {
    if (!req.isAuthenticated()) {
        return res.redirect("/login");
    }
    try {
        const { teamName, projectIdea, projectDomain, requiredSkills, membersRequired, requiredAvailability } = req.body;
        const skillsArray = typeof requiredSkills === "string"
            ? requiredSkills.split(",").map(s => s.trim()).filter(Boolean)
            : Array.isArray(requiredSkills) ? requiredSkills : [];
        const newTeam = new Teams({
            teamName,
            projectIdea,
            projectDomain,
            requiredSkills: skillsArray,
            membersRequired: membersRequired ? parseInt(membersRequired, 10) : 1,
            requiredAvailability: requiredAvailability || "Part-time",
            members: [req.user._id],
            createdBy: req.user._id
        });
        await newTeam.save();
        res.redirect("/teamforge");
    } catch (err) {
        console.error(err);
        res.redirect("/create-team");
    }
});

app.get("/community", communityController.getCommunityPage);
app.get("/api/community", communityController.getCommunityApi);
app.post("/teams/:teamId/invite", express.json(), communityController.createInvite);
app.get("/invites", communityController.getMyInvitesPage);
app.get("/api/me/invites", communityController.getMyInvitesApi);
app.post("/invites/:inviteId/accept", express.json(), communityController.acceptInvite);
app.post("/invites/:inviteId/reject", express.json(), communityController.rejectInvite);

app.get("/api/me/notifications", communityController.getNotificationsApi);
app.get("/api/teams/:teamId/readiness", async (req, res) => {
  const result = await calculateAndSaveReadinessScore(Teams, req.params.teamId);
  if (!result) return res.status(404).json({ error: "team_not_found" });
  res.json(result);
});
app.get("/teams/:teamId", async (req, res) => {
  const team = await Teams.findById(req.params.teamId).populate("members", "name skills role availability").lean();
  if (!team) return res.status(404).redirect("/teamforge");
  res.render("users/teamDetail.ejs", { team });
});
app.get("/join-requests", joinRequestController.getJoinRequestsPage);
app.get("/teams/:teamId/requests", joinRequestController.getTeamRequestsPage);

app.post("/teams/:teamId/join", joinRequestController.createRequest);
app.get("/teams/:teamId/join-requests", joinRequestController.listRequests);
app.post("/teams/:teamId/join-requests/:requestId/approve", joinRequestController.approveRequest);
app.post("/teams/:teamId/join-requests/:requestId/reject", joinRequestController.rejectRequest);

app.listen(5000,() => {
    console.log("app is listening to port 5000");
});