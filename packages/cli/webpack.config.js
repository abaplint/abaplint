/* eslint-disable @typescript-eslint/no-require-imports */
/* eslint-disable @typescript-eslint/no-var-requires */
const path = require("path");
const ThirdPartyNotices = require("../../scripts/third-party-notices.cjs");

module.exports = {
  entry: {
    cli: {
      import: "./build/src/cli.js",
    },
  },
  mode: "development",
  target: "node",
  devtool: false,
  output: {
    filename: "[name].js",
    path: path.resolve(__dirname, "build"),
  },
  plugins: [
    new ThirdPartyNotices(),
  ],
};