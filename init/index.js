const mongoose = require("mongoose");
const initData = require("./data.js");
const User = require("../models/user.js");
const Team = require("../models/teams.js")

mongoUrl = 'mongodb://127.0.0.1:27017/TeamForge';

main()
    .then(() => {
        console.log("connected to DB");
    })
    .catch((err) => console.log(err));

async function main() {
  await mongoose.connect(mongoUrl);
}

const initDB = async () => {

    await User.deleteMany({});
    await Team.deleteMany({});

    const users = initData.filter(item => item.type === "User");
    const teams = initData.filter(item => item.type === "Team");

    await User.insertMany(users);
    await Team.insertMany(teams);

    console.log("Data is initiated ✅");
};

initDB();
