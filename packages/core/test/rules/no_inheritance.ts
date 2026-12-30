import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {NoInheritance, NoInheritanceConf} from "../../src/rules";

async function run(abap: string, options: Partial<NoInheritanceConf> = {}): Promise<string[]> {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap));
  await reg.parseAsync();
  const conf = Object.assign(new NoInheritanceConf(), {enabled: true}, options);
  const rule = new NoInheritance();
  rule.setConfig(conf);
  rule.initialize(reg);
  return rule.run(reg.getFirstObject()!).map(i => `${i.getStart().getRow()},${i.getStart().getCol()}: ${i.getMessage()}`);
}

const INHERIT = "Do not inherit from lcl_super, use interfaces and composition";
const ABSTRACT = "Class lcl is ABSTRACT and needs a subclass, use an interface";
const FINAL = "Class lcl must be FINAL";

const tests: {title: string, abap: string, options?: Partial<NoInheritanceConf>, expected: string[]}[] = [
  {title: "parser error", abap: "sdf lksjdf lkj sdf", expected: []},
  {title: "plain class", abap: "CLASS lcl DEFINITION.\nENDCLASS.", expected: []},
  {title: "final class", abap: "CLASS lcl DEFINITION FINAL.\nENDCLASS.", options: {requireFinal: true}, expected: []},
  {title: "inheriting", abap: "CLASS lcl DEFINITION INHERITING FROM lcl_super.\nENDCLASS.", expected: ["1,38: " + INHERIT]},
  {title: "inheriting, final, over two lines",
    abap: "CLASS lcl DEFINITION FINAL\n  INHERITING FROM lcl_super.\nENDCLASS.",
    options: {requireFinal: true}, expected: ["2,19: " + INHERIT]},
  {title: "off by default", abap: "CLASS lcl DEFINITION ABSTRACT INHERITING FROM lcl_super.\nENDCLASS.", options: {enabled: false, requireFinal: true}, expected: []},
  {title: "abstract", abap: "CLASS lcl DEFINITION ABSTRACT.\nENDCLASS.", expected: ["1,7: " + ABSTRACT]},
  {title: "abstract, one issue with requireFinal", abap: "CLASS lcl DEFINITION ABSTRACT.\nENDCLASS.",
    options: {requireFinal: true}, expected: ["1,7: " + ABSTRACT]},
  {title: "abstract and final cannot have subclasses", abap: "CLASS lcl DEFINITION ABSTRACT FINAL.\nENDCLASS.",
    options: {requireFinal: true}, expected: []},
  {title: "abstract and inheriting", abap: "CLASS lcl DEFINITION ABSTRACT INHERITING FROM lcl_super.\nENDCLASS.",
    expected: ["1,47: " + INHERIT, "1,7: " + ABSTRACT]},
  {title: "not final", abap: "CLASS lcl DEFINITION CREATE PRIVATE.\nENDCLASS.", options: {requireFinal: true}, expected: ["1,7: " + FINAL]},
  {title: "test class, not final", abap: "CLASS lcl DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.\nENDCLASS.",
    options: {requireFinal: true}, expected: ["1,7: " + FINAL]},
  {title: "allowed superclass, case insensitive", abap: "CLASS lcx DEFINITION INHERITING FROM cx_static_check.\nENDCLASS.",
    options: {allowedSuperClasses: ["^CX_"]}, expected: []},
  {title: "allowed superclass, not final", abap: "CLASS lcl DEFINITION INHERITING FROM cx_static_check.\nENDCLASS.",
    options: {allowedSuperClasses: ["^CX_"], requireFinal: true}, expected: ["1,7: " + FINAL]},
  {title: "pattern does not match", abap: "CLASS lcl DEFINITION INHERITING FROM lcl_super.\nENDCLASS.",
    options: {allowedSuperClasses: ["^CX_"]}, expected: ["1,38: " + INHERIT]},
  {title: "the allowed superclass itself", abap: "CLASS lcl_super DEFINITION ABSTRACT.\nENDCLASS.\nCLASS lcl_base DEFINITION.\nENDCLASS.",
    options: {allowedSuperClasses: ["^lcl_super$", "^lcl_base$"], requireFinal: true}, expected: []},
  {title: "interfaces", abap: `INTERFACE lif_all.
  INTERFACES lif_one.
ENDINTERFACE.
CLASS lcl DEFINITION FINAL.
  PUBLIC SECTION.
    INTERFACES lif_all.
ENDCLASS.`, options: {requireFinal: true}, expected: []},
  {title: "deferred, load and implementation", abap: `CLASS lcl DEFINITION DEFERRED.
CLASS lcl DEFINITION LOAD.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`, options: {requireFinal: true}, expected: []},
];

describe("Rule: no_inheritance", () => {
  for (const test of tests) {
    it(test.title, async () => {
      expect(await run(test.abap, test.options)).to.deep.equal(test.expected);
    });
  }

  it("nothing is reported with the default configuration", () => {
    expect(new NoInheritance().getConfig().enabled).to.equal(false);
  });
});
