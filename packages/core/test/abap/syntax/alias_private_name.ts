import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, the name of a private alias of a superclass in a subclass", () => {
  const abap = (definition: string, method = "", options: {implementation?: string, superName?: string} = {}) => `
INTERFACE lif.
  TYPES ty TYPE c LENGTH 3.
  DATA v TYPE i.
  CONSTANTS k TYPE i VALUE 2.
  METHODS m.
  EVENTS e.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES av FOR lif~v.
    ALIASES am FOR lif~m.
    ALIASES ae FOR lif~e.
  PROTECTED SECTION.
    ALIASES ov FOR lif~v.
    ALIASES om FOR lif~m.
    ALIASES oe FOR lif~e.
  PRIVATE SECTION.
    ALIASES pl FOR lif~ty.
    ALIASES pv FOR lif~v.
    ALIASES pk FOR lif~k.
    ALIASES pm FOR lif~m.
    ALIASES pe FOR lif~e.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif~m.
  ENDMETHOD.
ENDCLASS.
CLASS lmid DEFINITION INHERITING FROM lcl.
ENDCLASS.
CLASS lmid IMPLEMENTATION.
ENDCLASS.
CLASS lsub DEFINITION INHERITING FROM ${options.superName || "lcl"}.
  PUBLIC SECTION.
    ${definition}
    METHODS run.
ENDCLASS.
CLASS lsub IMPLEMENTATION.
  METHOD run.
    ${method}
  ENDMETHOD.
  ${options.implementation || ""}
ENDCLASS.`;

  const pm = "METHOD pm. ENDMETHOD.";

  const ok: {[name: string]: string} = {
    "DATA, alias of an attribute": abap("DATA pv TYPE i.", "pv = 1. me->pv = 2."),
    "DATA, the attribute of the subclass is taken": abap("DATA pv TYPE string.", "DATA r TYPE REF TO string. r = REF #( pv )."),
    "DATA, alias of a type": abap("DATA pl TYPE i.", "pl = 1."),
    "DATA, alias of a method": abap("DATA pm TYPE i.", "pm = 1."),
    "DATA, alias of an event": abap("DATA pe TYPE i.", "pe = 1."),
    "DATA, alias of the superclass of the superclass": abap("DATA pv TYPE i.", "pv = 1.", {superName: "lmid"}),
    "CLASS-DATA": abap("CLASS-DATA pv TYPE i.", "pv = 1. lsub=>pv = 2."),
    "CONSTANTS, alias of a type": abap("CONSTANTS pl TYPE i VALUE 1.", "DATA(z) = pl."),
    "CONSTANTS, alias of an attribute": abap("CONSTANTS pv TYPE i VALUE 1.", "DATA(z) = pv."),
    "CONSTANTS, alias of a constant": abap("CONSTANTS pk TYPE i VALUE 1.", "DATA(z) = pk."),
    "METHODS, alias of a method": abap("METHODS pm.", "pm( ). me->pm( ).", {implementation: pm}),
    "METHODS, the method of the subclass is taken": abap("METHODS pm IMPORTING i TYPE i.", "pm( 1 ).", {implementation: pm}),
    "METHODS, alias of the superclass of the superclass": abap("METHODS pm.", "pm( ).", {implementation: pm, superName: "lmid"}),
    "METHODS, with a redefinition of the method behind the alias": abap(
      "METHODS lif~m REDEFINITION. METHODS pm.", "pm( ).", {implementation: "METHOD lif~m. ENDMETHOD. " + pm}),
    "METHODS, alias of an attribute": abap("METHODS pv.", "pv( ).", {implementation: "METHOD pv. ENDMETHOD."}),
    "METHODS, alias of a type": abap("METHODS pl.", "pl( ).", {implementation: "METHOD pl. ENDMETHOD."}),
    "METHODS, alias of an event": abap("METHODS pe.", "pe( ).", {implementation: "METHOD pe. ENDMETHOD."}),
    "CLASS-METHODS": abap("CLASS-METHODS pm.", "lsub=>pm( ).", {implementation: pm}),
    "EVENTS, alias of an event": abap("EVENTS pe EXPORTING VALUE(i) TYPE i.", "RAISE EVENT pe EXPORTING i = 1."),
    "EVENTS, alias of a method": abap("EVENTS pm.", "RAISE EVENT pm."),
    "EVENTS, alias of an attribute": abap("EVENTS pv.", "RAISE EVENT pv."),
    "EVENTS, alias of a type": abap("EVENTS pl.", "RAISE EVENT pl."),
  };

  for (const name in ok) {
    it("ok, " + name, () => {
      const issues = runProgram(ok[name], undefined, undefined, ".");
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
    });
  }

  const errors: {[name: string]: {abap: string, message: string}} = {
    "DATA, public alias of a method": {abap: abap("DATA am TYPE i."), message: "AM already declared in superclass"},
    "DATA, protected alias of a method": {abap: abap("DATA om TYPE i."), message: "OM already declared in superclass"},
    "CONSTANTS, public alias of an event": {abap: abap("CONSTANTS ae TYPE i VALUE 1."), message: "AE already declared in superclass"},
    "METHODS, public alias of a method": {
      abap: abap("METHODS am.", "", {implementation: "METHOD am. ENDMETHOD."}), message: "AM already declared in superclass"},
    "METHODS, protected alias of a method": {
      abap: abap("METHODS om.", "", {implementation: "METHOD om. ENDMETHOD."}), message: "OM already declared in superclass"},
    "METHODS, public alias of an attribute": {
      abap: abap("METHODS av.", "", {implementation: "METHOD av. ENDMETHOD."}), message: "AV already declared in superclass"},
    "METHODS, alias of the superclass of the superclass": {
      abap: abap("METHODS om.", "", {implementation: "METHOD om. ENDMETHOD.", superName: "lmid"}), message: "OM already declared in superclass"},
    "EVENTS, public alias of an event": {abap: abap("EVENTS ae."), message: "AE already declared in superclass"},
    "EVENTS, protected alias of an event": {abap: abap("EVENTS oe."), message: "OE already declared in superclass"},
  };

  for (const name in errors) {
    it("error, " + name, () => {
      const issues = runProgram(errors[name].abap, undefined, undefined, ".");
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
      expect(issues[0].getMessage()).to.contain(errors[name].message);
    });
  }

});
