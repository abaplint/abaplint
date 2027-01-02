import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("Syntax - LET in front of a result of COND and SWITCH", () => {

  it("COND, LET behind THEN and behind ELSE", () => {
    const issues = runProgram(`
DATA x TYPE i.
x = COND #( WHEN x = 0 THEN LET h = 5 IN h * 2 ELSE 1 ).
x = COND #( WHEN x = 0 THEN 1 ELSE LET k = 5 IN k * 2 ).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("SWITCH, LET behind THEN and behind ELSE", () => {
    const issues = runProgram(`
DATA x TYPE i.
x = SWITCH #( x WHEN 0 THEN LET m = 4 IN m ELSE LET n = 5 IN n ).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("COND, the LET in front of the body is visible in a result with its own LET", () => {
    const issues = runProgram(`
DATA x TYPE i.
x = COND #( LET a = 1 IN WHEN x = a THEN LET b = 2 IN a + b ELSE a ).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("COND, the same name in two results", () => {
    const issues = runProgram(`
DATA x TYPE i.
x = COND #( WHEN x = 0 THEN LET h = 1 IN h ELSE LET h = 2 IN h ).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("COND, a helper field is not visible in another result", () => {
    const issues = runProgram(`
DATA x TYPE i.
x = COND #( WHEN x = 0 THEN LET h = 5 IN h ELSE h ).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("\"h\" not found");
  });

  it("COND, a helper field is not visible in the following condition", () => {
    const issues = runProgram(`
DATA x TYPE i.
x = COND #( WHEN x = 0 THEN LET h = 5 IN h WHEN x = h THEN 1 ).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("\"h\" not found");
  });

  it("SWITCH, a helper field is not visible in another result", () => {
    const issues = runProgram(`
DATA x TYPE i.
x = SWITCH #( x WHEN 0 THEN LET m = 4 IN m ELSE m ).`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("\"m\" not found");
  });

  it("SWITCH, a helper field is not visible after the expression", () => {
    const issues = runProgram(`
DATA x TYPE i.
x = SWITCH #( x WHEN 0 THEN LET m = 4 IN m ELSE 1 ).
x = m.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("\"m\" not found");
  });

});
