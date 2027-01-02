import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {runProgram} from "./_syntax_utils";

const abap = (statement: string) => `REPORT zfoo.
CONSTANTS gc TYPE i VALUE 3.
DATA gv TYPE i.
INTERFACE lia.
  DATA an TYPE i.
  CLASS-DATA as TYPE i.
  CONSTANTS ak TYPE i VALUE 7.
ENDINTERFACE.
INTERFACE lif.
  INTERFACES lia.
  ALIASES al FOR lia~an.
  ALIASES alk FOR lia~ak.
  TYPES tt TYPE i.
  DATA n TYPE i.
  DATA n2 TYPE i.
  DATA c TYPE c LENGTH 5.
  DATA str TYPE string.
  DATA ro TYPE i READ-ONLY.
  DATA: BEGIN OF st, a TYPE i, b TYPE i, END OF st.
  CLASS-DATA cs TYPE i.
  CONSTANTS k TYPE i VALUE 6.
  METHODS m DEFAULT IGNORE.
  EVENTS ev.
ENDINTERFACE.
INTERFACE lig.
  INTERFACES lif.
ENDINTERFACE.
INTERFACE lih.
  INTERFACES if_void.
  DATA h TYPE i.
ENDINTERFACE.
CLASS lco DEFINITION.
  PUBLIC SECTION.
    INTERFACES lia.
    ALIASES coal FOR lia~ak.
    CONSTANTS pub TYPE i VALUE 1.
    CONSTANTS: BEGIN OF cst, a TYPE i VALUE 1, b TYPE i VALUE 2, END OF cst.
    DATA inst TYPE i.
ENDCLASS.
CLASS lco IMPLEMENTATION.
ENDCLASS.
CLASS lsup DEFINITION.
  PUBLIC SECTION.
    CONSTANTS sup TYPE i VALUE 1.
  PRIVATE SECTION.
    CONSTANTS prv TYPE i VALUE 1.
ENDCLASS.
CLASS lsup IMPLEMENTATION.
ENDCLASS.
CLASS lcl DEFINITION ABSTRACT INHERITING FROM lsup.
  PUBLIC SECTION.
    CONSTANTS co TYPE i VALUE 2.
    CLASS-DATA own TYPE i.
    CLASS-DATA ref TYPE REF TO lco.
    ${statement}
    CONSTANTS late TYPE i VALUE 2.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;

function run(statement: string): string[] {
  return runProgram(abap(statement)).map(i => i.getMessage());
}

/** the references in the statement, which is one row */
function references(statement: string): string[] {
  const code = abap(statement);
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", code)).parse();
  const row = code.split("\n").findIndex(l => l.includes(statement)) + 1;
  const found: string[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    for (const r of node.getData().references.filter(r => r.position.getStart().getRow() === row)) {
      found.push(`${r.referenceType} ${r.position.getName()} -> ${r.resolved?.getName()}`);
    }
    node.getChildren().forEach(collect);
  };
  collect(new SyntaxLogic(reg, reg.getFirstObject()! as ABAPObject).run().spaghetti.getTop());
  return found;
}

describe("syntax.ts, DATA VALUES of INTERFACES", () => {
  const valid = [
    "lif DATA VALUES n = lcl=>co",
    "lif DATA VALUES n = co",
    "lif DATA VALUES n = gc",
    "lif DATA VALUES n = sup",
    "lif DATA VALUES n = lcl=>sup",
    "lif DATA VALUES n = 1",
    "lif DATA VALUES n = -1",
    "lif DATA VALUES n = '1'",
    "lif DATA VALUES N = 1 n2 = 2",
    "lif DATA VALUES n = sy-repid",
    "lif DATA VALUES n = space",
    "lif DATA VALUES n = lif=>k",
    "lif DATA VALUES n = lif=>alk",
    "lif DATA VALUES n = lia=>ak",
    "lif DATA VALUES n = lco=>pub",
    "lif DATA VALUES n = lco=>cst-a",
    "lif DATA VALUES n = lco=>coal",
    "lif DATA VALUES n = ref->pub",
    "lif DATA VALUES st = lco=>cst",
    "lif DATA VALUES c = 'ab'",
    "lif DATA VALUES c = 'a' & 'b'",
    "lif DATA VALUES str = `ab`",
    "lif DATA VALUES cs = 1",
    "lif DATA VALUES ro = 1",
    "lif DATA VALUES al = 1",
    "lif DATA VALUES lia~an = 1",
    "lif DATA VALUES lia~as = 1",
    "lig DATA VALUES lif~n = 1",
    "lig DATA VALUES lif~al = 1",
    "lig DATA VALUES lia~an = 1",
    "lif ABSTRACT METHODS m DATA VALUES n = 1",
    "lif ALL METHODS ABSTRACT DATA VALUES n = 1",
    // void interfaces and classes
    "if_void DATA VALUES n = 1",
    "lih DATA VALUES h = 1 if_void~n = 2 foo = 3",
    "lif DATA VALUES n = cl_void=>foo",
  ];
  for (const v of valid) {
    it(`valid: ${v}`, () => {
      expect(run(`INTERFACES ${v}.`)).to.deep.equal([]);
    });
  }

  it("valid: chained", () => {
    expect(run("INTERFACES: lia DATA VALUES an = 1, if_void DATA VALUES n = 1 m = 2.")).to.deep.equal([]);
  });

  it("valid: the constant of an interface implemented before, and an alias for it", () => {
    expect(run("INTERFACES lia. ALIASES mk FOR lia~ak. INTERFACES if_void DATA VALUES a = lia~ak b = mk c = lcl=>mk.")).to.deep.equal([]);
  });

  const target = (name: string, intf = "lif") => `Attribute "${name}" not found in interface "${intf}"`;
  const constant = (name: string) => `DATA VALUES, "${name}" is a constant, it cannot get a value`;
  const value = (name: string) => `"${name}" not found, findTop`;
  const notConstant = (name: string) => `VALUE, ${name} is not a constant`;
  const twice = (name: string) => `DATA VALUES, more than one value for "${name}"`;

  const invalid: [string, string][] = [
    ["lif DATA VALUES zz = 1", target("zz")],
    ["lif DATA VALUES an = 1", target("an")],
    ["lif DATA VALUES lif~n = 1", target("lif~n")],
    ["lif DATA VALUES lia~zz = 1", target("lia~zz")],
    ["lif DATA VALUES m = 1", target("m")],
    ["lif DATA VALUES ev = 1", target("ev")],
    ["lif DATA VALUES tt = 1", target("tt")],
    ["lig DATA VALUES n = 1", target("n", "lig")],
    ["lig DATA VALUES lif~zz = 1", target("lif~zz", "lig")],
    ["lif DATA VALUES k = 1", constant("k")],
    ["lif DATA VALUES alk = 1", constant("alk")],
    ["lif DATA VALUES lia~ak = 1", constant("lia~ak")],
    ["lig DATA VALUES lif~k = 1", constant("lif~k")],
    ["lif DATA VALUES n = 1 N = 2", twice("N")],
    ["lif DATA VALUES al = 1 lia~an = 2", twice("lia~an")],
    ["if_void DATA VALUES n = 1 n = 2", twice("n")],
    ["lif DATA VALUES n = lcl=>nothing", value("nothing")],
    ["lif DATA VALUES n = nope", value("nope")],
    ["lif DATA VALUES n = k", value("k")],
    ["lif DATA VALUES n = prv", value("prv")],
    ["lif DATA VALUES n = late", value("late")],
    ["lif DATA VALUES n = lcl=>late", value("late")],
    ["lif DATA VALUES n = me->n", value("me")],
    ["lif DATA VALUES n = lco=>nope", `Attribute or constant "nope" not found in "lco"`],
    ["lif DATA VALUES n = gv", notConstant("gv")],
    ["lif DATA VALUES n = own", notConstant("own")],
    ["lif DATA VALUES n = lcl=>own", notConstant("lcl=>own")],
    ["lif DATA VALUES n = lco=>inst", notConstant("lco=>inst")],
    ["lif DATA VALUES n = lif=>n", notConstant("lif=>n")],
    ["lif DATA VALUES n = ref->inst", notConstant("ref->inst")],
    ["lif DATA VALUES n = sy-index", notConstant("sy-index")],
    ["lif DATA VALUES str = 'abc'(001)", "DATA VALUES, a text symbol is not possible"],
    ["if_void DATA VALUES n = gv", notConstant("gv")],
  ];
  for (const [code, message] of invalid) {
    it(`not valid: ${code}`, () => {
      expect(run(`INTERFACES ${code}.`)).to.deep.equal([message]);
    });
  }

  it("not valid: a text symbol", () => {
    expect(run("INTERFACES lif DATA VALUES str = text-001.").length).to.equal(1);
  });

  it("references of the attribute and its start value", () => {
    expect(references("INTERFACES lif DATA VALUES n = lcl=>co.")).to.have.members([
      "Object lif -> lif",
      "Write To n -> n",
      "Object lcl -> lcl",
      "Read From co -> co",
    ]);
  });

  it("references via an alias, an included interface and a component", () => {
    expect(references("INTERFACES lig DATA VALUES lif~al = lco=>cst-a lif~n = gc.")).to.have.members([
      "Object lig -> lig",
      "Write To lif~al -> an",
      "Object lco -> lco",
      "Read From cst -> cst",
      "Write To lif~n -> n",
      "Read From gc -> gc",
    ]);
  });
});
