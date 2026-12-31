import {expect} from "chai";
import {MemoryFile, Registry} from "../../src";
import {InvalidDateLiteral} from "../../src/rules";
import {testRule} from "./_utils";

testRule([
  {abap: "parser error.", cnt: 0},

  // CONV d( ), with d, a type of type d and # inferred
  {abap: `DATA(lv_date) = CONV d( '20240230' ).`, cnt: 1},
  {abap: `DATA(lv_date) = CONV d( \`20241301\` ).`, cnt: 1},
  {abap: `TYPES ty_date TYPE d.
DATA(lv_date) = CONV ty_date( '20230229' ).`, cnt: 1},
  {abap: `DATA lv_date TYPE d.
lv_date = CONV #( '20240000' ).`, cnt: 1},
  // DATA and CONSTANTS with VALUE
  {abap: `DATA lv_date TYPE d VALUE '20241301'.`, cnt: 1},
  {abap: `CONSTANTS lc_date TYPE d VALUE '20240431'.`, cnt: 1},
  // assignment to a target of type d, also a component
  {abap: `DATA lv_date TYPE d.
lv_date = '19000229'.`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         budat TYPE d,
       END OF ty_s.
DATA ls_s TYPE ty_s.
ls_s-budat = '20241232'.`, cnt: 1},

  // valid dates, leap years included, and the initial value
  {abap: `DATA(lv_date) = CONV d( '20240229' ).`, cnt: 0},
  {abap: `DATA(lv_date) = CONV d( '20000229' ).`, cnt: 0},
  {abap: `DATA lv_date TYPE d VALUE '00000000'.`, cnt: 0},
  {abap: `CONSTANTS lc_date TYPE d VALUE '99991231'.`, cnt: 0},
  {abap: `DATA lv_date TYPE d.
lv_date = '20241130'.`, cnt: 0},
  // targets of another type
  {abap: `DATA lv_text TYPE c LENGTH 8.
lv_text = '20241301'.`, cnt: 0},
  {abap: `DATA lv_string TYPE string VALUE \`20241301\`.`, cnt: 0},
  {abap: `DATA(lv_text) = CONV string( '20241301' ).`, cnt: 0},
  // a variable, another length, other characters
  {abap: `DATA lv_value TYPE c LENGTH 8 VALUE '20241301'.
DATA lv_date TYPE d.
lv_date = lv_value.`, cnt: 0},
  {abap: `DATA lv_date TYPE d.
lv_date = '2024130'.`, cnt: 0},
  {abap: `DATA lv_date TYPE d VALUE '2024-12-'.`, cnt: 0},
], InvalidDateLiteral);

describe("Rule: invalid_date_literal, message and position", () => {
  it("names the literal", () => {
    const file = new MemoryFile("zfoo.prog.abap", `DATA lv_date TYPE d.
lv_date = '20241301'.`);
    const reg = new Registry().addFile(file).parse();
    const issues = new InvalidDateLiteral().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`"20241301" is no valid date (yyyymmdd)`);
    expect(issues[0].getStart().getRow()).to.equal(2);
    expect(issues[0].getStart().getCol()).to.equal(11);
  });
});
