import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, ALIASES for a type of an interface", () => {
  const interfaces = `
INTERFACE lif.
  TYPES ty TYPE c LENGTH 3.
  TYPES: BEGIN OF st,
           f TYPE i,
         END OF st.
ENDINTERFACE.
INTERFACE lif2.
  TYPES ty TYPE i.
ENDINTERFACE.`;

  const lcl = (definition: string, method = "") => `${interfaces}
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ${definition}
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    ${method}
  ENDMETHOD.
ENDCLASS.`;

  const sub = (section: string, definition: string, method = "") => `${interfaces}
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ${section === "PUBLIC" ? "" : section + " SECTION."}
    ALIASES al FOR lif~ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
CLASS lsub DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    ${definition}
    METHODS run.
ENDCLASS.
CLASS lsub IMPLEMENTATION.
  METHOD run.
    ${method}
  ENDMETHOD.
ENDCLASS.`;

  const isInteger = "DATA x TYPE ty. DATA r TYPE REF TO i. r = REF #( x ).";
  const isInterfaceType = "DATA x TYPE al. DATA r TYPE REF TO lif~ty. r = REF #( x ).";

  const ok: {[name: string]: string} = {
    "type of the class with the name of the interface type": lcl("ALIASES al FOR lif~ty. TYPES ty TYPE i.", isInteger),
    "type of the class in front of the alias": lcl("TYPES ty TYPE i. ALIASES al FOR lif~ty.", isInteger),
    "the alias is the type of the interface": lcl("ALIASES al FOR lif~ty. TYPES ty TYPE i.", isInterfaceType),
    "structure": lcl("ALIASES al FOR lif~st. TYPES: BEGIN OF st, g TYPE i, END OF st.",
                     "DATA a TYPE st. DATA b TYPE al. a-g = 1. b-f = 2."),
    "alias in an expression": lcl("ALIASES al FOR lif~ty.", "DATA(x) = CONV al( 1 )."),
    "two aliases for one type": lcl("ALIASES al FOR lif~ty. ALIASES al2 FOR lif~ty.", "DATA x TYPE al. DATA y TYPE al2. x = y."),
    "types with one name in two interfaces": lcl("INTERFACES lif2. ALIASES al FOR lif~ty. ALIASES al2 FOR lif2~ty.",
                                                 "DATA x TYPE al2. DATA r TYPE REF TO i. r = REF #( x )."),
    "type of the program with the name of the interface type": "TYPES ty TYPE i." + lcl("ALIASES al FOR lif~ty.", isInteger),
    "type of the program with the name of the alias": "TYPES al TYPE i." + lcl("ALIASES al FOR lif~ty.", isInterfaceType),
    "alias with the name of the interface type": lcl("ALIASES ty FOR lif~ty.", "DATA x TYPE ty. DATA r TYPE REF TO lif~ty. r = REF #( x )."),
    "type of a subclass with the name of the interface type": sub("PUBLIC", "TYPES ty TYPE i.", isInteger),
    "public alias in a subclass": sub("PUBLIC", "", isInterfaceType),
    "protected alias in a subclass": sub("PROTECTED", "", isInterfaceType),
    "another alias in a subclass": sub("PUBLIC", "ALIASES al2 FOR lif~ty.", "DATA x TYPE al. DATA y TYPE al2. x = y."),
    "type of a subclass with the name of a private alias": sub("PRIVATE", "TYPES al TYPE i.", "DATA x TYPE al."),
  };

  for (const name in ok) {
    it("ok, " + name, () => {
      const issues = runProgram(ok[name], undefined, undefined, ".");
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
    });
  }

  const errors: {[name: string]: {abap: string, message: string}} = {
    "alias and type of the class with one name": {
      abap: lcl("ALIASES ty FOR lif~ty. TYPES ty TYPE i."), message: `"ty" already defined`},
    "the name of the interface type is not known in the class": {
      abap: lcl("ALIASES al FOR lif~ty.", "DATA(x) = NEW ty( 'abc' )."), message: `"ty" not found`},
    "the name of the interface type is not known in a subclass": {
      abap: sub("PUBLIC", "", "DATA(x) = NEW ty( 'abc' )."), message: `"ty" not found`},
    "private alias in a subclass": {
      abap: sub("PRIVATE", "", "DATA(x) = NEW al( 'abc' )."), message: `"al" not found`},
    "type of a subclass with the name of an inherited alias": {
      abap: sub("PUBLIC", "TYPES al TYPE i."), message: `"al" already defined`},
    "inherited alias declared again": {
      abap: sub("PUBLIC", "ALIASES al FOR lif~ty."), message: `"al" already defined`},
  };

  for (const name in errors) {
    it("error, " + name, () => {
      const issues = runProgram(errors[name].abap, undefined, undefined, ".");
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
      expect(issues[0].getMessage()).to.contain(errors[name].message);
    });
  }

});
