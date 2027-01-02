import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Version} from "../../../src/version";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";

function parse(abap: string): Registry {
  const config = Config.getDefault(Version.v816).get();
  config.rules = {"check_syntax": true, "parser_error": true};
  return new Registry(new Config(JSON.stringify(config)))
    .addFile(new MemoryFile("zfoobar.prog.abap", "REPORT zfoobar.\n" + abap)).parse() as Registry;
}

function run(abap: string): string[] {
  return parse(abap).findIssues().map(i => i.getMessage());
}

const FOO = "\nFORM foo.\nENDFORM.";
const ESCAPED = "\nFORM !foo.\nENDFORM.";
const PARAMETER = "\nFORM !foo USING !p TYPE i.\nENDFORM.";
const NAME30 = "a23456789012345678901234567890";

describe("check_syntax, the escape character in front of the name of a subroutine", () => {

  const valid = [
    "PERFORM !foo." + FOO,
    "PERFORM !FOO." + FOO,
    "PERFORM foo." + ESCAPED,
    "PERFORM !foo." + ESCAPED,
    "PERFORM !foo USING 1." + PARAMETER,
    "PERFORM !foo IN PROGRAM zfoobar." + FOO,
    "PERFORM !foo(zfoobar)." + FOO,
    "PERFORM !foo ON COMMIT." + FOO,
    `PERFORM !${NAME30}.\nFORM !${NAME30}.\nENDFORM.`,
  ];
  for (const abap of valid) {
    it(abap.replace(/\n/g, " "), () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const invalid: {abap: string, message: string}[] = [
    {abap: "PERFORM !nope." + FOO, message: "FORM definition \"nope\" not found"},
    {abap: `FORM !${NAME30}1.\nENDFORM.`, message: "FORM name longer than 30 characters"},
  ];
  for (const {abap, message} of invalid) {
    it(abap.replace(/\n/g, " "), () => {
      expect(run(abap)).to.deep.equal([message]);
    });
  }

  it("the actual parameters are checked", () => {
    expect(run("PERFORM !foo." + PARAMETER)).to.deep.equal(run("PERFORM foo." + PARAMETER.replace("!", "")));
    expect(run("PERFORM !foo." + PARAMETER).length).to.equal(1);
  });

  it("the name of the scope and of the file information", () => {
    const reg = parse(ESCAPED);
    const program = reg.getObject("PROG", "ZFOOBAR") as ABAPObject;
    expect(program.getABAPFiles()[0].getInfo().listFormDefinitions().map(f => f.name)).to.deep.equal(["foo"]);
    const scope = new SyntaxLogic(reg, program).run().spaghetti;
    const names: string[] = [];
    const walk = (node: ReturnType<typeof scope.getTop>) => {
      names.push(node.getIdentifier().sname);
      node.getChildren().forEach(walk);
    };
    walk(scope.getTop());
    expect(names).to.include("foo");
    expect(names).to.not.include("!foo");
  });

});
