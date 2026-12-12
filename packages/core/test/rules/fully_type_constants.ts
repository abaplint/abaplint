import {expect} from "chai";
import {FullyTypeConsantsConf, FullyTypeConstants} from "../../src/rules/fully_type_constants";
import {Config} from "../../src/config";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {ABAPObject} from "../../src/objects/_abap_object";
import {Issue} from "../../src/issue";
import {Unknown} from "../../src/abap/2_statements/statements/_statement";
import {testRuleWithVariableConfig} from "./_utils";

const configOnlyConstants = new FullyTypeConsantsConf();
configOnlyConstants.checkData = false;

const configDataAndConstants = new FullyTypeConsantsConf();
configDataAndConstants.checkData = true;

const configTypesOff = new FullyTypeConsantsConf();
configTypesOff.checkData = true;
configTypesOff.checkTypes = false;

const testCases: string[] = [
  `CONSTANTS: tested_name VALUE \`blah\`.`,
  `CONSTANTS: tested_name3 VALUE 1234.`,
  `DATA: foo VALUE 124.`,
  `DATA: foo VALUE \`blah\`.`,
  `CONSTANTS foo TYPE i VALUE 1.`,
  `DATA:
    foo TYPE i VALUE 1,
    bar TYPE REF TO lcl_foo,
    table TYPE TABLE OF mara.`,

  `CONSTANTS: BEGIN OF c_multi,
    foo VALUE 1,
    bar TYPE i VALUE 1,
   END OF c_multi.`,

  `DATA: BEGIN OF multi,
    foo VALUE 1,
    bar TYPE i VALUE 1,
  END OF multi.`,

  `DATA: BEGIN OF unnamed,
    foo TYPE c LENGTH 10,
    (10),
    bar TYPE c LENGTH 10,
  END OF unnamed.`,
];

const fullyTypeTests = [
  {
    abap: testCases[0],
    description: "only const, const string no type ",
    config: configOnlyConstants,
    issueLength: 1,
  },
  {
    abap: testCases[0],
    description: "both, const string no type",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: testCases[1],
    description: "only const, const number no type ",
    config: configOnlyConstants,
    issueLength: 1,
  },
  {
    abap: testCases[1],
    description: "both, const number no type",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: testCases[2],
    description: "only const, data number no type ",
    config: configOnlyConstants,
    issueLength: 0,
  },
  {
    abap: testCases[2],
    description: "both, data number no type",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: testCases[3],
    description: "only const, data string no type ",
    config: configOnlyConstants,
    issueLength: 0,
  },
  {
    abap: testCases[3],
    description: "both, data string no type",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: testCases[4],
    description: "only const, const with type",
    config: configOnlyConstants,
    issueLength: 0,
  },
  {
    abap: testCases[4],
    description: "both, const with type",
    config: configDataAndConstants,
    issueLength: 0,
  },
  {
    abap: testCases[5],
    description: "only const, data with various types",
    config: configOnlyConstants,
    issueLength: 0,
  },
  {
    abap: testCases[5],
    description: "both, data with various types",
    config: configDataAndConstants,
    issueLength: 0,
  },
  {
    abap: testCases[6],
    description: "only const, const struc, one not typed",
    config: configOnlyConstants,
    issueLength: 1,
  },
  {
    abap: testCases[6],
    description: "both, const struc, one not typed",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: testCases[7],
    description: "only const, data struc, one not typed",
    config: configOnlyConstants,
    issueLength: 0,
  },
  {
    abap: testCases[7],
    description: "both, data struc, one not typed",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: testCases[8],
    description: "both, data struc with unnamed field",
    config: configDataAndConstants,
    issueLength: 0,
  },
  {
    abap: `TYPES barfoo(20).`,
    description: "implicit TYPES length",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: `TYPES barfoo(20).`,
    description: "implicit TYPES length, data check off",
    config: configOnlyConstants,
    issueLength: 1,
  },
  {
    abap: `DATA foobar(20).`,
    description: "implicit DATA length",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: `DATA foobar(20).`,
    description: "implicit DATA length, data check off",
    config: configOnlyConstants,
    issueLength: 0,
  },
  {
    abap: `TYPES barfoo(20).
DATA foobar(20).`,
    description: "implicit TYPES and DATA",
    config: configDataAndConstants,
    issueLength: 2,
  },
  {
    abap: `TYPES: BEGIN OF t_items,
         mark,
       END OF t_items.`,
    description: "implicit structure component",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: `TYPES: BEGIN OF t_items, mark, END OF t_items.`,
    description: "implicit structure component, one line",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: `TYPES: BEGIN OF t_items,
         mark TYPE abap_bool,
       END OF t_items.`,
    description: "typed structure component",
    config: configDataAndConstants,
    issueLength: 0,
  },
  {
    abap: `TYPES foo(20) TYPE c.`,
    description: "inline length with explicit type",
    config: configDataAndConstants,
    issueLength: 0,
  },
  {
    abap: `TYPES foo LENGTH 10.`,
    description: "TYPES length without a type",
    config: configDataAndConstants,
    issueLength: 1,
  },
  {
    abap: `TYPES barfoo(20).`,
    description: "checkTypes off",
    config: configTypesOff,
    issueLength: 0,
  },
  {
    abap: `TYPES barfoo(20).
DATA foobar(20).`,
    description: "checkTypes off still checks data",
    config: configTypesOff,
    issueLength: 1,
  },
  {
    abap: `CONSTANTS foo VALUE 'a'.`,
    description: "checkTypes off still checks constants",
    config: configTypesOff,
    issueLength: 1,
  },
  {
    abap: `TYPES: BEGIN OF ENUM moo, blah, END OF ENUM moo.`,
    description: "enum value is not a type definition",
    config: configDataAndConstants,
    issueLength: 0,
  },
];

testRuleWithVariableConfig(fullyTypeTests, FullyTypeConstants);

const explicitTypes = `TYPES foo TYPE c LENGTH 20.
TYPES bar TYPE i.
TYPES tab TYPE TABLE OF mara.
TYPES stable TYPE STANDARD TABLE OF mara.
TYPES range TYPE RANGE OF i.
TYPES liked LIKE bar.
TYPES ref TYPE REF TO lcl_foo.
TYPES sized(20) TYPE c.
TYPES structured TYPE STRUCTURE FOR ACTION IMPORT zentity~zaction.
TYPES lob TYPE ztype LOB HANDLE FOR ALL COLUMNS.
TYPES specified TYPE ztype CLIENT SPECIFIED mandt.
TYPES anytype TYPE ANY STRUCTURE.
TYPES anycontaining TYPE ANY STRUCTURE CONTAINING comp1 TYPE c.`;

function highlighted(abap: string, issue: Issue): string {
  const line = abap.split("\n")[issue.getStart().getRow() - 1];
  return line.substring(issue.getStart().getCol() - 1, issue.getEnd().getCol() - 1);
}

function runParsed(abap: string, config: FullyTypeConsantsConf): Issue[] {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
  const obj = reg.getFirstObject();
  expect(obj).to.be.instanceof(ABAPObject);
  const file = (obj as ABAPObject).getABAPFiles()[0];
  for (const stat of file.getStatements()) {
    expect(stat.get()).to.not.be.instanceof(Unknown, "statement did not parse: " + stat.concatTokens());
  }
  const rule = new FullyTypeConstants();
  rule.setConfig(config);
  return [...rule.initialize(reg).run(obj!)];
}

describe("fully_type_constants TYPES details", () => {
  it("uses constant, data and type descriptions", () => {
    const abap = `CONSTANTS foo VALUE 'a'.
DATA foobar(20).
TYPES barfoo(20).`;
    const issues = runParsed(abap, configDataAndConstants);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "Fully type constant definition, no implicit typing",
      "Fully type data definition, no implicit typing",
      "Fully type type definition, no implicit typing",
    ]);
    expect(issues.map(i => highlighted(abap, i))).to.deep.equal(["foo", "foobar", "barfoo"]);
  });

  it("flags the untyped structure component", () => {
    const abap = `TYPES: BEGIN OF t_items,
         mark,
         flag TYPE abap_bool,
       END OF t_items.`;
    const issues = runParsed(abap, configDataAndConstants);
    expect(issues).to.have.length(1);
    expect(issues[0].getMessage()).to.equal("Fully type type definition, no implicit typing");
    expect(highlighted(abap, issues[0])).to.equal("mark");
  });

  it("does not flag explicit TYPES forms", () => {
    const issues = runParsed(explicitTypes, configDataAndConstants);
    expect(issues).to.have.length(0);
  });

  it("flags implicit TYPES when checkTypes is omitted", () => {
    const abap = `TYPES barfoo(20).`;
    const rule = new Config(JSON.stringify({
      rules: {fully_type_constants: {checkData: true}},
    })).getEnabledRules()[0] as FullyTypeConstants;
    expect(rule.getConfig().checkTypes).to.equal(true);
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const issues = rule.initialize(reg).run(reg.getFirstObject()!);
    expect(issues).to.have.length(1);
    expect(issues[0].getMessage()).to.equal("Fully type type definition, no implicit typing");
    expect(highlighted(abap, issues[0])).to.equal("barfoo");
  });

  it("does not flag an enum value when the file structure does not build", () => {
    const abap = `TYPES: BEGIN OF ENUM moo, blah, END OF ENUM moo.
TYPES outside(20).
IF 1 = 1.`;
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const file = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0];
    expect(file.getStructure()).to.equal(undefined);
    const issues = runParsed(abap, configDataAndConstants);
    expect(issues.map(i => highlighted(abap, i))).to.deep.equal(["outside"]);
  });
});