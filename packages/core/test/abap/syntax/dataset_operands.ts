import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, operands of DELETE, GET and SET DATASET", () => {
  const expectError = (abap: string, message: string) => {
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(message);
  };

  const expectOk = (abap: string) => {
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0, issues[0]?.getMessage());
  };

  it("error, DELETE DATASET of an unknown variable", () => {
    expectError(`DELETE DATASET lv_undefined1.`, `"lv_undefined1" not found, findTop`);
  });

  it("error, GET DATASET of an unknown variable", () => {
    expectError(`DATA p TYPE i.
GET DATASET lv_undefined2 POSITION p.`, `"lv_undefined2" not found, findTop`);
  });

  it("error, SET DATASET of an unknown variable", () => {
    expectError(`DATA p TYPE i.
SET DATASET lv_undefined4 POSITION p.`, `"lv_undefined4" not found, findTop`);
  });

  it("error, SET DATASET POSITION of an unknown variable", () => {
    expectError(`DATA f TYPE string.
SET DATASET f POSITION lv_undefined5.`, `"lv_undefined5" not found, findTop`);
  });

  it("ok, constants and literals as file name and position", () => {
    expectOk(`CONSTANTS c_file TYPE string VALUE \`a.txt\`.
DATA p TYPE i.
DELETE DATASET c_file.
GET DATASET c_file POSITION p.
GET DATASET \`b.txt\` POSITION p.
SET DATASET c_file POSITION p.
SET DATASET c_file POSITION END OF FILE.
SET DATASET c_file POSITION 10.
DELETE DATASET \`c.txt\`.`);
  });
});
