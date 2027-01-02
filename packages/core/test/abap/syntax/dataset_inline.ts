import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, dataset statements with an inline declaration", () => {
  const program = (statement: string): string => `
DATA f TYPE string.
DATA x TYPE string.
${statement}`;

  const expectError = (statement: string, message: string) => {
    const issues = runProgram(program(statement));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(message);
  };

  const expectOk = (statement: string) => {
    const issues = runProgram(program(statement));
    expect(issues.length).to.equal(0, issues[0]?.getMessage());
  };

  it("ok, GET DATASET POSITION and ATTRIBUTES", () => {
    expectOk(`GET DATASET f POSITION DATA(p).
GET DATASET f ATTRIBUTES DATA(a).
WRITE: p, a-fixed-mode.`);
  });

  it("ok, OPEN DATASET MESSAGE", () => {
    expectOk(`OPEN DATASET f FOR INPUT IN TEXT MODE ENCODING UTF-8 MESSAGE DATA(m).
WRITE m.`);
  });

  it("ok, READ DATASET ACTUAL LENGTH and LENGTH", () => {
    expectOk(`READ DATASET f INTO x ACTUAL LENGTH DATA(alen).
READ DATASET f INTO x LENGTH DATA(len).
WRITE: alen, len.`);
  });

  it("ok, the variables of the dataset statements declared upfront", () => {
    expectOk(`DATA p TYPE i.
DATA m TYPE string.
GET DATASET f POSITION p.
OPEN DATASET f FOR INPUT IN TEXT MODE ENCODING UTF-8 MESSAGE m.
READ DATASET f INTO x ACTUAL LENGTH p.`);
  });

  it("error, READ DATASET INTO DATA( )", () => {
    expectError(`READ DATASET f INTO DATA(y).`, `Inline declaration "DATA(y)" not possible in READ DATASET INTO`);
  });

  it("error, READ DATASET INTO FIELD-SYMBOL( )", () => {
    expectError(`READ DATASET f INTO FIELD-SYMBOL(<y>).`, `Inline declaration "FIELD-SYMBOL(<y>)" not possible in READ DATASET INTO`);
  });

  it("error, GET DATASET POSITION of an unknown variable", () => {
    expectError(`GET DATASET f POSITION unknown.`, `"unknown" not found, Target`);
  });
});
