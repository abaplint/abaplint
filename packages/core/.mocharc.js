// run in parallel on CI only, locally the tests run in one process
module.exports = process.env.CI ? {parallel: true, jobs: 4, reporter: "dot"} : {};
