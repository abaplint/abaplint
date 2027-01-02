import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("Syntax - LET in SWITCH and CAST", () => {

  it("SWITCH, a binding in the operand and in a result", () => {
    const issues = runProgram(`
DATA lv_in TYPE i VALUE 2.
DATA(lv) = SWITCH string( LET x = lv_in * 10 t = \`twenty\` IN x
  WHEN 10 THEN \`ten\`
  WHEN 20 THEN t
  ELSE \`other\` ).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("SWITCH, a field symbol", () => {
    const issues = runProgram(`
TYPES ty_t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA lt TYPE ty_t.
DATA(lv) = SWITCH string( LET <c> = lt[ 1 ] IN <c> WHEN 3 THEN \`three\` ELSE \`other\` ).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("SWITCH, the binding is not visible after the expression", () => {
    const issues = runProgram(`
DATA lv_in TYPE i VALUE 2.
DATA(lv) = SWITCH string( LET x = lv_in IN x WHEN 2 THEN \`two\` ELSE \`other\` ).
DATA(after) = x.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("\"x\" not found");
  });

  it("CAST, a binding in the operand", () => {
    const issues = runProgram(`
CLASS lcl DEFINITION.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA obj TYPE REF TO object.
  DATA(ref) = CAST lcl( LET o = obj IN o ).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("CAST, the binding is not visible after the expression", () => {
    const issues = runProgram(`
CLASS lcl DEFINITION.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA obj TYPE REF TO object.
  DATA(ref) = CAST lcl( LET o = obj IN o ).
  DATA(after) = o.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("\"o\" not found");
  });

});
