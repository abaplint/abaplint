import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, EVENTS parameters must be passed by VALUE", () => {

  it("error, a parameter named value is passed by reference", () => {
    const issues = runProgram(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS changed EXPORTING value TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal(["Event parameter value must be passed by VALUE"]);
  });

  it("ok, a parameter named value passed by VALUE", () => {
    const issues = runProgram(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS changed EXPORTING VALUE(value) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("ok, escaped !VALUE", () => {
    const issues = runProgram(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS changed EXPORTING !VALUE(iv_foo) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

});
