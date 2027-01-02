import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
DATA c1 TYPE c LENGTH 1.
DATA c2 TYPE c LENGTH 2.
DATA n1 TYPE n LENGTH 1.
DATA n2 TYPE n LENGTH 2.
DATA x1 TYPE x LENGTH 1.
DATA x2 TYPE x LENGTH 2.
DATA str TYPE string.
DATA big TYPE int8.
DATA dec TYPE decfloat34.
DATA float TYPE f.
DATA packed TYPE p LENGTH 8 DECIMALS 2.
DATA flag TYPE abap_bool.
DATA tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA dref TYPE REF TO i.
DATA range TYPE RANGE OF i.
DATA: BEGIN OF row,
        flag TYPE abap_bool,
      END OF row.
FIELD-SYMBOLS <any> TYPE any.
`;

function run(abap: string): string[] {
  return runProgram(definitions + abap, []).map(i => i.getMessage());
}

describe("syntax, Boolean value expressions", () => {

  for (const target of ["c1", "n1", "x1", "str", "a", "big", "dec", "float", "packed", "flag", "row-flag", "tab[ 1 ]"]) {
    it("ok, target " + target, () => {
      expect(run(target + " = b <> c.")).to.deep.equal([]);
    });
  }

  for (const target of ["c2", "n2", "x2", "tab", "row", "dref"]) {
    it("error, target " + target, () => {
      expect(run(target + " = b <> c.")).to.deep.equal([
        `"${target}" cannot take a truth value, its type is not Boolean-like`]);
    });
  }

  for (const source of [
    "( b = c )",
    "NOT b = c",
    "NOT ( b = c )",
    "b EQ c",
    "b BETWEEN 1 AND 5",
    "b IN range",
    "str CS `or`",
    "str IS INITIAL",
    "dref IS NOT BOUND",
    "b > 1 AND c < 2",
    "b > 1 OR line_exists( tab[ 1 ] )",
    "( b > 1 OR c < 2 ) AND a = 3",
    "NOT line_exists( tab[ 1 ] )",
  ]) {
    it("ok, source " + source, () => {
      expect(run("flag = " + source + ".")).to.deep.equal([]);
    });
  }

  it("generic target", () => {
    expect(run("ASSIGN a TO <any>.\n<any> = b > c.")).to.deep.equal([]);
  });

  it("inline declaration", () => {
    expect(run("DATA(res) = b > c.\nres = b < c.")).to.deep.equal([]);
  });

  it("the operands are checked", () => {
    expect(run("flag = b > missing.")).to.deep.equal([`"missing" not found, findTop`]);
  });

  it("a multiple assignment is not a comparison", () => {
    // a comparison of b and tab is an error with another message
    expect(run("a = b = tab.")).to.deep.equal(["Incompatible types"]);
  });

});
