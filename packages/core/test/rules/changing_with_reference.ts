import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {ChangingWithReference, ChangingWithReferenceConf} from "../../src/rules";
import {testRuleFixCount} from "./_utils";

function enabled(): ChangingWithReference {
  const conf = new ChangingWithReferenceConf();
  conf.enabled = true;
  const rule = new ChangingWithReference();
  rule.setConfig(conf);
  return rule;
}

async function run(abap: string, rule = enabled()): Promise<string[]> {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap));
  await reg.parseAsync();
  return rule.initialize(reg).run(reg.getFirstObject()!)
    .map(i => `${i.getStart().getRow()},${i.getStart().getCol()}: ${i.getMessage()}`);
}

const clas = (methods: string) => `CLASS lcl DEFINITION.\n  PUBLIC SECTION.\n${methods}\nENDCLASS.`;
const message = (name: string) => `Pass ${name} by VALUE, as the method has CHANGING parameters`;

const tests: {title: string, abap: string, expected: string[]}[] = [
  {title: "parser error", abap: "sdf lksjdf lkj sdf", expected: []},
  {title: "METHODS", abap: clas("METHODS foo IMPORTING iv TYPE i CHANGING cv TYPE i."), expected: ["3,23: " + message("iv")]},
  {title: "CLASS-METHODS", abap: clas("CLASS-METHODS foo IMPORTING iv TYPE i CHANGING cv TYPE i."), expected: ["3,29: " + message("iv")]},
  {title: "ABSTRACT, with EXPORTING", abap: clas("METHODS foo ABSTRACT IMPORTING iv TYPE i EXPORTING ev TYPE i CHANGING cv TYPE i."),
    expected: ["3,32: " + message("iv")]},
  {title: "one issue for each parameter", abap: clas("METHODS foo IMPORTING a TYPE i VALUE(b) TYPE i c TYPE i OPTIONAL CHANGING cv TYPE i."),
    expected: ["3,23: " + message("a"), "3,48: " + message("c")]},
  {title: "in an interface", abap: "INTERFACE lif.\n  METHODS foo IMPORTING iv TYPE i CHANGING cv TYPE i.\nENDINTERFACE.",
    expected: ["2,25: " + message("iv")]},
  {title: "chained, only the method with CHANGING",
    abap: clas("METHODS: foo IMPORTING a TYPE i,\n  bar IMPORTING b TYPE i CHANGING cv TYPE i."),
    expected: ["4,17: " + message("b")]},
  {title: "a parameter named value", abap: clas("METHODS foo IMPORTING value TYPE i CHANGING cv TYPE i."), expected: ["3,23: " + message("value")]},
  {title: "already VALUE", abap: clas("METHODS foo IMPORTING VALUE(iv) TYPE i CHANGING cv TYPE i."), expected: []},
  {title: "already VALUE, escaped", abap: clas("METHODS foo IMPORTING !VALUE(iv) TYPE i CHANGING cv TYPE i."), expected: []},
  {title: "no CHANGING", abap: clas("METHODS foo IMPORTING iv TYPE i EXPORTING ev TYPE i."), expected: []},
  {title: "only CHANGING", abap: clas("METHODS foo CHANGING cv TYPE i."), expected: []},
  {title: "redefinition", abap: clas("METHODS foo REDEFINITION."), expected: []},
];

const fixes: {title: string, before: string, after: string, count: number}[] = [
  {title: "name", before: "iv TYPE i", after: "VALUE(iv) TYPE i", count: 1},
  {title: "escaped name", before: "!iv TYPE i", after: "VALUE(iv) TYPE i", count: 1},
  {title: "REFERENCE", before: "REFERENCE(iv) TYPE i", after: "VALUE(iv) TYPE i", count: 1},
  {title: "escaped REFERENCE", before: "!REFERENCE(iv) TYPE i", after: "VALUE(iv) TYPE i", count: 1},
  {title: "several, with PREFERRED PARAMETER", before: "a TYPE i DEFAULT 2\n  b TYPE i OPTIONAL PREFERRED PARAMETER a",
    after: "VALUE(a) TYPE i DEFAULT 2\n  VALUE(b) TYPE i OPTIONAL PREFERRED PARAMETER a", count: 2},
];

describe("Rule: changing_with_reference", () => {
  for (const test of tests) {
    it(test.title, async () => {
      expect(await run(test.abap)).to.deep.equal(test.expected);
    });
  }

  for (const fix of fixes) {
    it("quick fix, " + fix.title, () => {
      const abap = (importing: string) => clas(`METHODS foo IMPORTING ${importing} CHANGING cv TYPE i.`);
      testRuleFixCount(abap(fix.before), abap(fix.after), enabled(), undefined, undefined, true, fix.count);
    });
  }

  it("off by default", async () => {
    const abap = clas("METHODS foo IMPORTING iv TYPE i CHANGING cv TYPE i.");
    expect(await run(abap, new ChangingWithReference())).to.deep.equal([]);
  });
});
