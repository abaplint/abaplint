import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, inherited ALIASES in the definition of a subclass", () => {
  const abap = (definition: string, options: {program?: string, superName?: string, method?: string} = {}) => `
${options.program || ""}
INTERFACE lif.
  TYPES ty TYPE c LENGTH 3.
  TYPES: BEGIN OF st,
           f TYPE i,
         END OF st.
  DATA v TYPE i.
  CONSTANTS k TYPE i VALUE 2.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES al FOR lif~ty.
    ALIASES ast FOR lif~st.
    ALIASES av FOR lif~v.
    ALIASES ak FOR lif~k.
  PROTECTED SECTION.
    ALIASES ol FOR lif~ty.
    ALIASES ov FOR lif~v.
  PRIVATE SECTION.
    ALIASES pl FOR lif~ty.
    ALIASES pv FOR lif~v.
    ALIASES pk FOR lif~k.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
CLASS lmid DEFINITION INHERITING FROM lcl.
ENDCLASS.
CLASS lmid IMPLEMENTATION.
ENDCLASS.
CLASS lsub DEFINITION INHERITING FROM ${options.superName || "lcl"}.
  PUBLIC SECTION.
    ${definition}
${options.method === undefined ? "ENDCLASS." : `    METHODS run.
ENDCLASS.
CLASS lsub IMPLEMENTATION.
  METHOD run.
    ${options.method}
  ENDMETHOD.
ENDCLASS.`}`;

  // resolves to the type of the interface, not to anything else with the name of the alias
  const isInterfaceType = "DATA r TYPE REF TO lif~ty. r = REF #( x ).";
  const isInteger = "DATA r TYPE REF TO i. r = REF #( x ).";

  const ok: {[name: string]: string} = {
    "TYPE": abap("DATA x TYPE al.", {method: isInterfaceType}),
    "TYPE, alias of the super class of the super class": abap("DATA x TYPE al.", {superName: "lmid", method: isInterfaceType}),
    "TYPE, the alias hides a type of the program": abap("DATA x TYPE al.", {program: "TYPES al TYPE i.", method: isInterfaceType}),
    "TYPE, a private alias does not hide a type of the program": abap("DATA x TYPE pl.", {program: "TYPES pl TYPE i.", method: isInteger}),
    "TYPE, protected alias": abap("DATA x TYPE ol.", {method: isInterfaceType}),
    "TYPE, component of a structure": abap("DATA x TYPE ast-f.", {method: isInteger}),
    "LIKE": abap("DATA x LIKE av.", {method: isInteger}),
    "LIKE, protected alias": abap("DATA x LIKE ov.", {method: isInteger}),
    "LENGTH": abap("DATA x TYPE c LENGTH ak.", {method: "x = 'ab'."}),
    "VALUE": abap("CONSTANTS x TYPE i VALUE ak.", {method: "DATA(y) = x."}),
    "parameter of a method": abap("METHODS m IMPORTING i TYPE al j LIKE av DEFAULT ak."),
    "parameter of an event": abap("EVENTS e EXPORTING VALUE(i) TYPE al."),
    "parameters with the names of aliases": abap("METHODS m IMPORTING av TYPE i al TYPE al."),
    "another alias for the same component": abap("ALIASES al2 FOR lif~ty. DATA x TYPE al2.", {method: isInterfaceType}),
    "type with the name of a private alias": abap("TYPES pl TYPE i. TYPES pv TYPE i. DATA x TYPE pl.", {method: isInteger}),
    "alias with the name of a private alias": abap("ALIASES pl FOR lif~ty. ALIASES pv FOR lif~v. DATA x TYPE pl.", {method: isInterfaceType}),
  };

  for (const name in ok) {
    it("ok, " + name, () => {
      const issues = runProgram(ok[name], undefined, undefined, ".");
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
    });
  }

  const errors: {[name: string]: {abap: string, message: string}} = {
    "LENGTH, private alias": {abap: abap("DATA x TYPE c LENGTH pk."), message: `"pk" not found`},
    "VALUE, private alias": {abap: abap("CONSTANTS x TYPE i VALUE pk."), message: `"pk" not found`},
    "type, alias of a type": {abap: abap("TYPES al TYPE i."), message: `"al" already defined`},
    "type, protected alias of a type": {abap: abap("TYPES ol TYPE i."), message: `"ol" already defined`},
    "type, alias of the super class of the super class": {
      abap: abap("TYPES al TYPE i.", {superName: "lmid"}), message: `"al" already defined`},
    "type, alias of an attribute": {abap: abap("TYPES av TYPE i."), message: `"av" already defined`},
    "type, alias of a constant": {abap: abap("TYPES ak TYPE i."), message: `"ak" already defined`},
    "attribute, alias of a type": {abap: abap("DATA al TYPE i."), message: `"al" already defined`},
    "attribute, alias of an attribute": {abap: abap("DATA av TYPE i."), message: `"av" already defined`},
    "constant, alias of a constant": {abap: abap("CONSTANTS ak TYPE i VALUE 1."), message: `"ak" already defined`},
    "alias, alias of a type": {abap: abap("ALIASES al FOR lif~ty."), message: `"al" already defined`},
    "alias of a type, alias of an attribute": {abap: abap("ALIASES av FOR lif~ty."), message: `"av" already defined`},
  };

  for (const name in errors) {
    it("error, " + name, () => {
      const issues = runProgram(errors[name].abap, undefined, undefined, ".");
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
      expect(issues[0].getMessage()).to.contain(errors[name].message);
    });
  }

});
