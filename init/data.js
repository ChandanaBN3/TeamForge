const mongoose = require("mongoose");

const data = [

  // ================= USERS =================
  {
    type: "User",
    _id: new mongoose.Types.ObjectId("650000000000000000000001"),
    name: "Arjun Rao",
    email: "arjun@gmail.com",
    skills: ["React", "JavaScript", "HTML", "CSS"],
    interestedDomains: ["Web Development", "EdTech"],
    availability: "Full-Time (Hackathon Hours)",
    experience: "Intermediate",
    role: "Frontend Developer"
  },
  {
    type: "User",
    _id: new mongoose.Types.ObjectId("650000000000000000000002"),
    name: "Meera Nair",
    email: "meera@gmail.com",
    skills: ["Node.js", "Express", "MongoDB"],
    interestedDomains: ["Web Development", "FinTech"],
    availability: "Full-Time (Hackathon Hours)",
    experience: "Advanced",
    role: "Backend Developer"
  },
  {
    type: "User",
    _id: new mongoose.Types.ObjectId("650000000000000000000003"),
    name: "Rohit Verma",
    email: "rohit@gmail.com",
    skills: ["Python", "Machine Learning", "TensorFlow"],
    interestedDomains: ["AI/ML", "Healthcare"],
    availability: "Full-Time (Hackathon Hours)",
    experience: "Advanced",
    role: "ML Engineer"
  },
  {
    type: "User",
    _id: new mongoose.Types.ObjectId("650000000000000000000004"),
    name: "Sneha Kulkarni",
    email: "sneha@gmail.com",
    skills: ["Figma", "UI/UX"],
    interestedDomains: ["Design"],
    availability: "Full-Time (Hackathon Hours)",
    experience: "Intermediate",
    role: "UI/UX Designer"
  },
  {
    type: "User",
    _id: new mongoose.Types.ObjectId("650000000000000000000005"),
    name: "Ananya Shah",
    email: "ananya@gmail.com",
    skills: ["Presentation", "Research"],
    interestedDomains: ["Startups"],
    availability: "Part-Time (Evenings)",
    experience: "Beginner",
    role: "Presenter"
  },

  // ================= TEAMS =================
  {
    type: "Team",
    teamName: "Hack Titans",
    projectIdea: "AI-powered Smart Health Monitoring System for early disease detection and prevention.",
    projectDomain: "Healthcare",
    requiredSkills: ["React", "Node.js", "Machine Learning", "UI/UX"],
    requiredAvailability: "Full-Time (Hackathon Hours)",
    membersRequired: 4,
    members: [
      new mongoose.Types.ObjectId("650000000000000000000001"),
      new mongoose.Types.ObjectId("650000000000000000000002"),
      new mongoose.Types.ObjectId("650000000000000000000003"),
      new mongoose.Types.ObjectId("650000000000000000000004")
    ],
    createdBy: new mongoose.Types.ObjectId("650000000000000000000001")
  },
  {
    type: "Team",
    teamName: "Code Crafters",
    projectIdea: "Budget tracking app for students.",
    projectDomain: "FinTech",
    requiredSkills: ["React", "Node.js", "MongoDB"],
    requiredAvailability: "Full-Time (Hackathon Hours)",
    membersRequired: 4,
    members: [
      new mongoose.Types.ObjectId("650000000000000000000001"),
      new mongoose.Types.ObjectId("650000000000000000000002")
    ],
    createdBy: new mongoose.Types.ObjectId("650000000000000000000001")
  },
  {
    type: "Team",
    teamName: "Dream Builders",
    projectIdea: "App",
    projectDomain: "EdTech",
    requiredSkills: ["Machine Learning", "UI/UX"],
    requiredAvailability: "Full-Time (Hackathon Hours)",
    membersRequired: 3,
    members: [
      new mongoose.Types.ObjectId("650000000000000000000005")
    ],
    createdBy: new mongoose.Types.ObjectId("650000000000000000000005")
  }

];

module.exports = data;