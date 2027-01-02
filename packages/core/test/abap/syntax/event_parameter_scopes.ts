import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ScopeType} from "../../../src/abap/5_syntax/_scope_type";
import {IdentifierMeta} from "../../../src/abap/types/_typed_identifier";
import {IntegerType, StringType} from "../../../src/abap/types/basic";
import {Issue} from "../../../src/issue";
import {Position} from "../../../src/position";
import {UnknownTypes, UnusedVariables} from "../../../src/rules";

function parse(abap: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  return {reg, obj, ...new SyntaxLogic(reg, obj).run()};
}

/** the scopes of the events with the parameters and their types, "parent name: parameter type, ..." */
function events(node: ISpaghettiScopeNode): string[] {
  const ret: string[] = [];
  const {stype, sname} = node.getIdentifier();
  if (stype === ScopeType.MethodDefinition && sname === "event definition") {
    const vars = node.getData().vars;
    const list = Object.keys(vars).map(name => name.toLowerCase() + " " + vars[name].getType().constructor.name);
    ret.push(`${node.getParent()?.getIdentifier().sname}: ${list.join(", ")}`);
  }
  for (const c of node.getChildren()) {
    ret.push(...events(c));
  }
  return ret;
}

function check(abap: string): {scopes: string[], issues: string[]} {
  const {spaghetti, issues} = parse(abap);
  return {scopes: events(spaghetti.getTop()), issues: issues.map(i => i.getMessage())};
}

function inClass(statements: string): string {
  return `CLASS lcl DEFINITION ABSTRACT.
  PUBLIC SECTION.
    ${statements}
ENDCLASS.`;
}

function inInterface(statements: string): string {
  return `INTERFACE lcl.
    ${statements}
ENDINTERFACE.`;
}

describe("syntax.ts, the parameters of events are in a scope", () => {

  it("events and methods of an interface and a class", () => {
    const {spaghetti, issues} = parse(`
INTERFACE lif.
  EVENTS changed EXPORTING VALUE(iv_new) TYPE i.
  METHODS set IMPORTING iv_value TYPE i.
ENDINTERFACE.
CLASS lcl DEFINITION ABSTRACT.
  PUBLIC SECTION.
    EVENTS closed EXPORTING VALUE(iv_reason) TYPE i.
    CLASS-EVENTS opened EXPORTING VALUE(iv_mode) TYPE i.
    METHODS calc ABSTRACT IMPORTING iv_input TYPE i.
ENDCLASS.`);
    expect(issues.length).to.equal(0);

    const found: string[] = [];
    const search = (node: ISpaghettiScopeNode) => {
      for (const name in node.getData().vars) {
        if (name.startsWith("IV_")) {
          found.push(name.toLowerCase() + " " + node.getIdentifier().stype);
        }
      }
      node.getChildren().forEach(search);
    };
    search(spaghetti.getTop());
    expect(found).to.deep.equal([
      "iv_new method_definition",
      "iv_value method_definition",
      "iv_reason method_definition",
      "iv_mode method_definition",
      "iv_input method_definition",
    ]);
  });

  for (const [kind, wrap] of [["class", inClass], ["interface", inInterface]] as const) {
    it(kind + ", chained, the same parameter name, OPTIONAL and DEFAULT, no parameters", () => {
      expect(check(wrap(`EVENTS: one EXPORTING VALUE(a) TYPE i OPTIONAL VALUE(b) TYPE string DEFAULT 'A',
      two EXPORTING VALUE(a) TYPE string,
      three.
    CLASS-EVENTS four EXPORTING !VALUE(a) TYPE i VALUE(sender) TYPE i.`))).to.deep.equal({
        scopes: [
          "lcl: a IntegerType, b StringType",
          "lcl: a StringType",
          "lcl: ",
          "lcl: a IntegerType, sender IntegerType",
        ],
        issues: [],
      });
    });

    it(kind + ", a parameter with the name of a component", () => {
      expect(check(wrap(`DATA a TYPE i.
    TYPES b TYPE i.
    METHODS c ABSTRACT.
    EVENTS d EXPORTING VALUE(a) TYPE b VALUE(b) TYPE b VALUE(c) TYPE b VALUE(d) TYPE b.`.replace(kind === "class" ? "" : " ABSTRACT", "")))).to.deep.equal({
        scopes: ["lcl: a IntegerType, b IntegerType, c IntegerType, d IntegerType"],
        issues: [],
      });
    });

    it(kind + ", LIKE an earlier parameter, also with the name of an attribute", () => {
      expect(check(wrap(`DATA b TYPE i.
    EVENTS one EXPORTING VALUE(a) TYPE string VALUE(c) LIKE a.
    EVENTS two EXPORTING VALUE(b) TYPE string VALUE(c) LIKE b.
    EVENTS three EXPORTING VALUE(c) LIKE b VALUE(b) TYPE string.`))).to.deep.equal({
        scopes: [
          "lcl: a StringType, c StringType",
          "lcl: b StringType, c StringType",
          "lcl: c IntegerType, b StringType",
        ],
        issues: [],
      });
    });

    it(kind + ", LIKE a later parameter, the parameter itself or one of another event is unknown", () => {
      expect(check(wrap(`EVENTS one EXPORTING VALUE(c) LIKE a VALUE(a) TYPE string.
    EVENTS two EXPORTING VALUE(b) LIKE b.
    EVENTS three EXPORTING VALUE(c) LIKE a.`)).scopes).to.deep.equal([
        "lcl: c UnknownType, a StringType",
        "lcl: b UnknownType",
        "lcl: c UnknownType",
      ]);
    });

    it(kind + ", DEFAULT does not see the parameters", () => {
      const abap = wrap(`EVENTS one EXPORTING VALUE(a) TYPE string VALUE(b) TYPE i DEFAULT a.`);
      expect(check(abap).issues).to.deep.equal([`"a" not found, findTop`]);
      expect(check("CONSTANTS a TYPE i VALUE 2.\n" + abap)).to.deep.equal({
        scopes: ["lcl: a StringType, b IntegerType"],
        issues: [],
      });
      expect(check(wrap(`EVENTS one EXPORTING VALUE(sy) TYPE i VALUE(b) TYPE d DEFAULT sy-datum.`)).issues).to.deep.equal([]);
    });

    it(kind + ", error, the same parameter twice", () => {
      expect(check(wrap(`EVENTS one EXPORTING VALUE(a) TYPE i VALUE(A) TYPE string.`))).to.deep.equal({
        scopes: ["lcl: a IntegerType"],
        issues: [`Event parameter "A" already defined`],
      });
    });
  }

  it("the metadata, and the scope found by position", () => {
    const {spaghetti} = parse(`INTERFACE lif.
  EVENTS: one EXPORTING VALUE(a) TYPE i,
    two EXPORTING VALUE(a) TYPE string.
  DATA b TYPE i.
ENDINTERFACE.`);
    const at = (row: number, col: number) => spaghetti.lookupPosition(new Position(row, col), "zfoobar.prog.abap");
    expect(at(2, 32)?.findVariable("a")?.getType()).to.be.instanceof(IntegerType);
    expect(at(3, 26)?.findVariable("a")?.getType()).to.be.instanceof(StringType);
    expect(at(4, 8)?.getIdentifier().sname).to.equal("lif");
    expect(at(2, 32)?.findVariable("a")?.getMeta()).to.deep.equal([IdentifierMeta.EventParameter, IdentifierMeta.PassByValue]);
    expect(at(4, 8)?.findVariable("a")).to.equal(undefined);
  });

  it("raised and handled, the parameters are not seen in the methods", () => {
    const {scopes, issues} = check(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS one EXPORTING VALUE(a) TYPE i.
    METHODS raise.
    METHODS handle FOR EVENT one OF lcl IMPORTING a sender.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD raise.
    DATA a TYPE i.
    RAISE EVENT one EXPORTING a = a.
  ENDMETHOD.
  METHOD handle.
    WRITE a.
    sender->raise( ).
  ENDMETHOD.
ENDCLASS.`);
    expect(scopes).to.deep.equal(["lcl: a IntegerType"]);
    expect(issues).to.deep.equal([]);
  });

  it("the parameters are not reported as unused, and every unknown type is, as for methods", () => {
    const run = (rule: UnknownTypes | UnusedVariables, abap: string): string[] => {
      const {reg, obj} = parse(abap);
      return rule.initialize(reg).run(obj).map((i: Issue) => i.getMessage());
    };
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS one EXPORTING VALUE(a) TYPE i VALUE(b) TYPE i DEFAULT 2.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
INTERFACE lif.
  CLASS-EVENTS one EXPORTING VALUE(a) TYPE i VALUE(b) LIKE a.
ENDINTERFACE.`;
    expect(run(new UnusedVariables(), abap)).to.deep.equal([]);
    expect(run(new UnknownTypes(), abap)).to.deep.equal([]);

    const unknown = run(new UnknownTypes(), abap.replace("TYPE i VALUE(b) TYPE i DEFAULT 2", "TYPE zone VALUE(b) TYPE ztwo"));
    expect(unknown.length).to.equal(2);
    expect(unknown[0]).to.match(/^Contains unknown, .*ZONE/i);
    expect(unknown[1]).to.match(/^Variable "B" contains unknown: .*ZTWO/i);
  });

  it("METHODS, DEFAULT does not see the parameters either", () => {
    const messages = (abap: string) => parse(abap).issues.map(i => i.getMessage());
    for (const wrap of [inClass, inInterface]) {
      for (const [parameters, name] of [
        ["IMPORTING a TYPE i b TYPE i DEFAULT a", "a"],
        ["IMPORTING a TYPE i CHANGING b TYPE i DEFAULT a", "a"],
        ["IMPORTING b TYPE i DEFAULT b", "b"],
      ]) {
        const abap = wrap(`METHODS m ${parameters}.`);
        expect(messages(abap)).to.deep.equal([`"${name}" not found, findTop`]);
        expect(messages(`CONSTANTS ${name} TYPE i VALUE 2.\n` + abap)).to.deep.equal([]);
      }
      expect(messages(wrap("METHODS m IMPORTING sy TYPE i b TYPE d DEFAULT sy-datum."))).to.deep.equal([]);
      expect(messages(wrap("METHODS m IMPORTING a TYPE string b LIKE a."))).to.deep.equal([]);
    }
  });

});
