import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, ALIASES and REDEFINITION of the alias in the same class", () => {
  const abap = (definition: string, implementation: string, more = "") => `
INTERFACE lif_a.
  METHODS m.
  METHODS m2.
  METHODS f RETURNING VALUE(r) TYPE i.
  CLASS-METHODS s.
  DATA v TYPE i.
  CONSTANTS k TYPE i VALUE 1.
  TYPES ty TYPE i.
ENDINTERFACE.
INTERFACE lif_c.
  INTERFACES lif_a.
  ALIASES cm FOR lif_a~m.
ENDINTERFACE.
INTERFACE lif_z.
  METHODS z.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_c.
    METHODS own.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif_a~m.
  ENDMETHOD.
  METHOD lif_a~m2.
  ENDMETHOD.
  METHOD lif_a~f.
  ENDMETHOD.
  METHOD lif_a~s.
  ENDMETHOD.
  METHOD own.
  ENDMETHOD.
ENDCLASS.
CLASS lsub DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    ${definition}
ENDCLASS.
CLASS lsub IMPLEMENTATION.
  ${implementation}
ENDCLASS.
${more}`;

  const alias = "ALIASES b FOR lif_a~m.\n";
  const redefinition = "METHODS b REDEFINITION.\n";
  const method = "METHOD b.\nENDMETHOD.\n";
  const subsub = (name: string) => `
CLASS lss DEFINITION INHERITING FROM lsub.
  PUBLIC SECTION.
    METHODS ${name} REDEFINITION.
ENDCLASS.
CLASS lss IMPLEMENTATION.
  METHOD b.
    super->b( ).
  ENDMETHOD.
ENDCLASS.`;

  const ok: {name: string, code: string}[] = [
    {name: "implemented with the alias", code: abap(alias + redefinition, method)},
    {name: "implemented with the name of the interface method", code: abap(alias + redefinition, "METHOD lif_a~m.\nENDMETHOD.")},
    {name: "FINAL", code: abap(alias + "METHODS b FINAL REDEFINITION.", method)},
    {name: "alias with the name of the method", code: abap("ALIASES m FOR lif_a~m.\nMETHODS m REDEFINITION.", "METHOD m.\nENDMETHOD.")},
    {name: "alias of an alias", code: abap("ALIASES b FOR lif_c~cm.\n" + redefinition, method)},
    {name: "parameters", code: abap("ALIASES b FOR lif_a~f.\n" + redefinition, "METHOD b.\nr = super->lif_a~f( ).\nENDMETHOD.")},
    {name: "chained, two methods", code: abap(
      "ALIASES: b FOR lif_a~m, c FOR lif_a~m2.\nMETHODS: b REDEFINITION, c REDEFINITION.", method + "METHOD c.\nENDMETHOD.")},
    {name: "two aliases of the method", code: abap(alias + "ALIASES b2 FOR lif_a~m.\n" + redefinition, "METHOD b2.\nENDMETHOD.")},
    {name: "calls", code: abap(alias + redefinition + "METHODS t.",
                               method + "METHOD t.\nb( ).\nme->b( ).\nlif_a~m( ).\nENDMETHOD.")},
    {name: "redefined again with the alias", code: abap(alias + redefinition, method, subsub("b"))},
    {name: "redefined again with the interface method", code: abap(alias + redefinition, method, subsub("lif_a~m"))},
  ];
  for (const t of ok) {
    it("ok, " + t.name, () => {
      expect(runProgram(t.code).map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  const defined = `"b" already defined, ALIASES`;
  const error: {name: string, code: string, message?: string}[] = [
    {name: "in front of ALIASES", code: abap(redefinition + alias, method)},
    {name: "without REDEFINITION", code: abap(alias + "METHODS b.", method)},
    {name: "static method", code: abap("ALIASES b FOR lif_a~s.\n" + redefinition, method)},
    {name: "attribute", code: abap("ALIASES b FOR lif_a~v.\n" + redefinition, "")},
    {name: "constant", code: abap("ALIASES b FOR lif_a~k.\n" + redefinition, "")},
    {name: "type", code: abap("ALIASES b FOR lif_a~ty.\n" + redefinition, "")},
    {name: "interface of the class itself", code: abap("INTERFACES lif_z.\nALIASES b FOR lif_z~z.\n" + redefinition, method)},
    {name: "PROTECTED SECTION", code: abap("PROTECTED SECTION.\n" + alias + redefinition, method)},
    {name: "public alias, redefined in the PROTECTED SECTION", code: abap(alias + "PROTECTED SECTION.\n" + redefinition, method)},
    {name: "redefined twice", code: abap(alias + redefinition + "METHODS lif_a~m REDEFINITION.", method)},
    {name: "redefined twice, two aliases", code: abap(
      alias + "ALIASES b2 FOR lif_a~m.\n" + redefinition + "METHODS b2 REDEFINITION.", method)},
    {name: "method of the superclass", code: abap(
      "ALIASES own FOR lif_a~m.\nMETHODS own REDEFINITION.", "METHOD own.\nENDMETHOD."), message: `"own" already defined, ALIASES`},
  ];
  for (const t of error) {
    it("error, " + t.name, () => {
      expect(runProgram(t.code).map(i => i.getMessage())).to.include(t.message ?? defined);
    });
  }
});
