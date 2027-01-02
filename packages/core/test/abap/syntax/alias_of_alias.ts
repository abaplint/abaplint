import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, ALIASES for an alias declared in an interface", () => {
  const abap = (options: {definition?: string, run?: string, subclass?: string, method?: string, form?: string, section?: string}) => `
INTERFACE lif_a.
  TYPES ty TYPE c LENGTH 3.
  TYPES: BEGIN OF st,
           f TYPE i,
         END OF st.
  DATA v TYPE i.
  DATA w TYPE st.
  CLASS-DATA s TYPE i.
  CONSTANTS k TYPE i VALUE 2.
  METHODS m IMPORTING p TYPE i OPTIONAL.
  EVENTS e.
ENDINTERFACE.
INTERFACE lif_c.
  INTERFACES lif_a.
  ALIASES cty FOR lif_a~ty.
  ALIASES cst FOR lif_a~st.
  ALIASES cv FOR lif_a~v.
  ALIASES cw FOR lif_a~w.
  ALIASES cs FOR lif_a~s.
  ALIASES ck FOR lif_a~k.
  ALIASES cm FOR lif_a~m.
  ALIASES ce FOR lif_a~e.
ENDINTERFACE.
INTERFACE lif_d.
  INTERFACES lif_c.
  ALIASES dty FOR lif_c~cty.
  ALIASES dv FOR lif_c~cv.
  ALIASES dk FOR lif_c~ck.
  ALIASES dm FOR lif_c~cm.
  DATA x TYPE dty.
  DATA y LIKE dv.
  CONSTANTS z TYPE i VALUE dk.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_d.
    METHODS run.
    ${options.section === undefined ? "" : options.section + " SECTION."}
    ALIASES aty FOR lif_c~cty.
    ALIASES ast FOR lif_c~cst.
    ALIASES av FOR lif_c~cv.
    ALIASES aw FOR lif_c~cw.
    ALIASES as FOR lif_c~cs.
    ALIASES ak FOR lif_c~ck.
    ALIASES am FOR lif_c~cm.
    ALIASES ae FOR lif_c~ce.
    ALIASES ty3 FOR lif_d~dty.
    ALIASES v3 FOR lif_d~dv.
    ALIASES k3 FOR lif_d~dk.
    ALIASES m3 FOR lif_d~dm.
    ${options.definition || ""}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD ${options.method || "am"}.
    v3 = p.
  ENDMETHOD.
  METHOD run.
    ${options.run || ""}
  ENDMETHOD.
ENDCLASS.
${options.subclass === undefined ? "" : `CLASS lsub DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    DATA x TYPE aty.
    DATA y LIKE av.
    CONSTANTS z TYPE i VALUE ak.
    METHODS sub.
ENDCLASS.
CLASS lsub IMPLEMENTATION.
  METHOD sub.
    ${options.subclass}
  ENDMETHOD.
ENDCLASS.`}
${options.form === undefined ? "" : `FORM foo.
  DATA lo TYPE REF TO lcl.
  ${options.form}
ENDFORM.`}`;

  const ok: {[name: string]: string} = {
    "attributes": abap({run: "av = av + ak + as. aw-f = 1."}),
    "attributes, three interfaces": abap({run: "v3 = v3 + k3."}),
    "attributes, me->": abap({run: "me->av = me->ak. me->v3 = me->aw-f."}),
    "type of the interface": abap({run: "DATA x TYPE aty. DATA r TYPE REF TO lif_a~ty. r = REF #( x )."}),
    "type of the interface, three interfaces": abap({run: "DATA x TYPE ty3. DATA r TYPE REF TO lif_a~ty. r = REF #( x )."}),
    "component of the type": abap({run: "DATA x TYPE ast-f. DATA r TYPE REF TO i. r = REF #( x )."}),
    "LIKE": abap({run: "DATA x LIKE av. DATA r TYPE REF TO i. r = REF #( x )."}),
    "method": abap({run: "am( p = 1 ). m3( 1 ). me->am( )."}),
    "event": abap({run: "RAISE EVENT ae."}),
    "private aliases, in the class": abap({section: "PRIVATE", run: "av = ak. am( )."}),
    "definition": abap({definition: "DATA x TYPE aty. DATA y LIKE v3. DATA z TYPE c LENGTH ak. CONSTANTS c TYPE i VALUE k3."}),
    "implementation, alias for three interfaces": abap({method: "m3"}),
    "implementation, alias of the interface": abap({method: "lif_c~cm"}),
    "implementation, name of the method": abap({method: "lif_a~m"}),
    "subclass": abap({subclass: "av = ak + v3. am( ). RAISE EVENT ae."}),
    "outside of the class": abap({form: "lo->av = lcl=>ak. lo->v3 = 1. lcl=>as = 1. lo->am( ). DATA x TYPE lcl=>ty3."}),
  };

  for (const name in ok) {
    it("ok, " + name, () => {
      const issues = runProgram(ok[name], undefined, undefined, ".");
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
    });
  }

  const errors: {[name: string]: {abap: string, message: string}} = {
    "write to a constant": {abap: abap({run: "ak = 1."}), message: `"k" cannot be modified, it is readonly`},
    "unknown component of a structure": {abap: abap({run: "aw-nope = 1."}), message: `Component "nope" not found in structure`},
    "alias of the interface without the interface": {abap: abap({run: "cv = 1."}), message: `"cv" not found, Target`},
    "alias not declared in the interface": {
      abap: abap({definition: "ALIASES a2 FOR lif_c~nope."}),
      message: "Component nope not found in interface lif_c"},
    "attribute with the name of the alias": {abap: abap({definition: "DATA av TYPE i."}), message: `Variable name "av" already defined`},
    "type with the name of the alias": {abap: abap({definition: "TYPES aty TYPE i."}), message: `Type name "aty" already defined`},
    "private alias in a subclass": {
      abap: abap({section: "PRIVATE", subclass: "av = 1."}).replace("DATA x TYPE aty.", "").replace("DATA y LIKE av.", "").replace("VALUE ak", "VALUE 1"),
      message: `"av" not found, Target`},
    "private alias outside of the class": {
      abap: abap({section: "PRIVATE", form: "lo->av = 1."}),
      message: `Attribute "av" is private and cannot be accessed`},
  };

  for (const name in errors) {
    it("error, " + name, () => {
      const issues = runProgram(errors[name].abap, undefined, undefined, ".");
      expect(issues.map(i => i.getMessage())).to.include(errors[name].message);
    });
  }
});
