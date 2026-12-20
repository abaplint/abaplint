import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, ASSIGNING and REFERENCE INTO of INSERT and MODIFY itab", () => {
  const program = (statement: string): string => `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 3,
         n TYPE i,
       END OF ty_row.
DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA ti TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE ty_row.
DATA rr TYPE REF TO ty_row.
DATA ri TYPE REF TO i.
FIELD-SYMBOLS <g> TYPE ty_row.
FIELD-SYMBOLS <x> TYPE i.
${statement}`;

  const expectError = (statement: string, message: string) => {
    const issues = runProgram(program(statement));
    expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
    expect(issues[0].getMessage()).to.equal(message);
  };

  const expectOk = (statement: string) => {
    const issues = runProgram(program(statement));
    expect(issues.length).to.equal(0, issues[0]?.getMessage());
  };

  const lines = "ASSIGNING and REFERENCE INTO are only possible for a single row, not with LINES OF";
  const where = "ASSIGNING and REFERENCE INTO are only possible for a single row, not with WHERE";

  it("ok, MODIFY ASSIGNING FIELD-SYMBOL( ) has the row type", () => {
    expectOk(`MODIFY t FROM w INDEX 1 ASSIGNING FIELD-SYMBOL(<f>).
<f>-n = 1.
rr = REF #( <f> ).`);
  });

  it("ok, MODIFY TABLE ASSIGNING FIELD-SYMBOL( ) has the row type", () => {
    expectOk(`MODIFY TABLE t FROM w ASSIGNING FIELD-SYMBOL(<f>).
<f>-k = 'A'.`);
  });

  it("ok, INSERT ASSIGNING FIELD-SYMBOL( ) has the row type, not the type of the work area", () => {
    expectOk(`INSERT '12' INTO ti INDEX 1 ASSIGNING FIELD-SYMBOL(<i>).
ri = REF #( <i> ).`);
  });

  it("ok, INSERT INITIAL LINE ASSIGNING FIELD-SYMBOL( )", () => {
    expectOk(`INSERT INITIAL LINE INTO TABLE t ASSIGNING FIELD-SYMBOL(<f>).
<f>-n = 1.`);
  });

  it("error, INSERT LINES OF ASSIGNING FIELD-SYMBOL( )", () => {
    expectError(`INSERT LINES OF ti INTO TABLE ti ASSIGNING FIELD-SYMBOL(<h>).`, lines);
  });

  it("error, INSERT LINES OF INDEX ASSIGNING", () => {
    expectError(`INSERT LINES OF ti INTO ti INDEX 1 ASSIGNING <x>.`, lines);
  });

  it("error, INSERT LINES OF REFERENCE INTO", () => {
    expectError(`INSERT LINES OF ti INTO TABLE ti REFERENCE INTO ri.`, lines);
  });

  it("error, MODIFY WHERE ASSIGNING", () => {
    expectError(`MODIFY t FROM w TRANSPORTING n WHERE n > 0 ASSIGNING <g>.`, where);
  });

  it("error, MODIFY ASSIGNING FIELD-SYMBOL( ) WHERE", () => {
    expectError(`MODIFY t FROM w TRANSPORTING n ASSIGNING FIELD-SYMBOL(<f>) WHERE n > 0.`, where);
  });

  it("error, MODIFY REFERENCE INTO WHERE", () => {
    expectError(`MODIFY t FROM w TRANSPORTING n REFERENCE INTO rr WHERE n > 0.`, where);
  });
});
