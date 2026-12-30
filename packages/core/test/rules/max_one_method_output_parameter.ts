import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {ABAPObject} from "../../src/objects/_abap_object";
import {Registry} from "../../src/registry";
import {Severity} from "../../src/severity";
import {Config} from "../../src/config";
import {MaxOneMethodOutputParameter} from "../../src/rules";
import * as Statements from "../../src/abap/2_statements/statements";

async function findIssues(abap: string, expectedMethods = 1) {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap));
  await reg.parseAsync();
  const obj = reg.getFirstObject()!;
  expect(obj).to.be.instanceOf(ABAPObject);
  const file = (obj as ABAPObject).getABAPFiles()[0];
  expect(file.getStructure()?.findAllStatements(Statements.MethodDef).length).to.equal(expectedMethods);
  const rule = new MaxOneMethodOutputParameter();
  return rule.initialize(reg).run(obj);
}

function classWithMethod(decl: string) {
  return `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    ${decl}
ENDCLASS.`;
}

describe("Rule: max one method output parameter", () => {
  for (const declaration of [
    "METHODS run.",
    "METHODS run IMPORTING a TYPE i b TYPE i.",
    "METHODS run EXPORTING a TYPE i.",
    "METHODS run CHANGING a TYPE any.",
    "METHODS run RETURNING VALUE(result) TYPE string.",
    "METHODS run IMPORTING a TYPE i b TYPE i EXPORTING result TYPE i RAISING cx_root.",
  ]) {
    it("accepts " + declaration, async () => {
      expect((await findIssues(classWithMethod(declaration))).length).to.equal(0);
    });
  }

  for (const declaration of [
    "METHODS run EXPORTING a TYPE i b TYPE i.",
    "METHODS run CHANGING a TYPE i OPTIONAL b TYPE i OPTIONAL.",
    "METHODS run EXPORTING a TYPE i CHANGING b TYPE i.",
    "METHODS run EXPORTING a TYPE i RETURNING VALUE(result) TYPE string.",
    "CLASS-METHODS run EXPORTING VALUE(a) TYPE i REFERENCE(b) TYPE i.",
    "METHODS run CHANGING a TYPE ANY STRUCTURE b TYPE i.",
  ]) {
    it("reports " + declaration, async () => {
      const issues = await findIssues(classWithMethod(declaration));
      expect(issues.length).to.equal(1);
      expect(issues[0].getKey()).to.equal("max_one_method_output_parameter");
      expect(issues[0].getMessage()).to.include("2");
    });
  }

  it("reports one diagnostic with the total count and honors severity", async () => {
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", classWithMethod(
      "METHODS run EXPORTING a TYPE i b TYPE i CHANGING c TYPE i.")));
    await reg.parseAsync();
    const rule = new MaxOneMethodOutputParameter();
    rule.setConfig({...rule.getConfig(), severity: Severity.Warning});
    const issues = rule.initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("3");
    expect(issues[0].getSeverity()).to.equal(Severity.Warning);
  });

  it("skips malformed input", async () => {
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", "sdf lksjdf lkj sdf"));
    await reg.parseAsync();
    expect(new MaxOneMethodOutputParameter().initialize(reg).run(reg.getFirstObject()!).length).to.equal(0);
  });

  it("registers in the rule configuration", () => {
    expect(Config.getDefault().getEnabledRules().map(rule => rule.getMetadata().key)).to.include("max_one_method_output_parameter");
  });

  it("checks an interface declaration", async () => {
    const issues = await findIssues(`INTERFACE lif.
    METHODS run EXPORTING a TYPE i b TYPE i.
ENDINTERFACE.`);
    expect(issues.length).to.equal(1);
  });

  it("keeps chained method declarations separate", async () => {
    const issues = await findIssues(classWithMethod("METHODS: first EXPORTING a TYPE i, second CHANGING b TYPE i, third EXPORTING a TYPE i b TYPE i."), 3);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("2");
  });
});
