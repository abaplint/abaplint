import {expect} from "chai";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
const schemaPost = require("../../../scripts/schema_post.js");

describe("scripts/schema_post", () => {
  it("writes schema.json and schema.ts with LF line endings", () => {
    const scripts = path.join(__dirname, "..", "..", "..", "scripts");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "abaplint-schema-"));
    try {
      const json = fs.readFileSync(path.join(scripts, "schema.json"), "utf8").replace(/\r\n/g, "\n");
      const ts = fs.readFileSync(path.join(scripts, "schema.ts"), "utf8").replace(/\r\n/g, "\n");
      fs.writeFileSync(path.join(dir, "schema.json"), json.replace(/\n/g, "\r\n"));
      fs.writeFileSync(path.join(dir, "schema.ts"), ts.replace(/\n/g, "\r\n"));

      schemaPost.run(dir);

      expect(fs.readFileSync(path.join(dir, "schema.json"), "utf8")).to.not.include("\r");
      expect(fs.readFileSync(path.join(dir, "schema.ts"), "utf8")).to.not.include("\r");
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });
});
