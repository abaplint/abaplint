import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
TYPES: BEGIN OF ty_s, f TYPE i, g TYPE c LENGTH 4, END OF ty_s.
TYPES tt TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY.
CLASS lcl_friend DEFINITION DEFERRED.
INTERFACE lif_friend.
ENDINTERFACE.
INTERFACE lif.
  DATA iro TYPE i READ-ONLY.
  DATA irw TYPE i.
  CLASS-DATA isro TYPE i READ-ONLY.
  CONSTANTS ic TYPE i VALUE 1.
ENDINTERFACE.
CLASS lcl_sub DEFINITION DEFERRED.
CLASS lcl DEFINITION FRIENDS lcl_friend lif_friend.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES aro FOR lif~iro.
    ALIASES ac FOR lif~ic.
    DATA ro TYPE i READ-ONLY.
    DATA txt TYPE c LENGTH 10 READ-ONLY.
    DATA str TYPE string READ-ONLY.
    DATA s TYPE ty_s READ-ONLY.
    DATA tab TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY READ-ONLY.
    DATA ref TYPE REF TO lcl READ-ONLY.
    DATA dref TYPE REF TO ty_s READ-ONLY.
    DATA rw TYPE i.
    CLASS-DATA sro TYPE i READ-ONLY.
    CONSTANTS c TYPE i VALUE 1.
    CONSTANTS: BEGIN OF cs, x TYPE i VALUE 1, END OF cs.
    METHODS exp EXPORTING e TYPE i.
    METHODS cha CHANGING ch TYPE i.
    METHODS ret RETURNING VALUE(r) TYPE i.
    METHODS run IMPORTING o TYPE REF TO lcl u TYPE REF TO lcl_sub i TYPE REF TO lif.
ENDCLASS.
CLASS lcl_sub DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    METHODS run_sub IMPORTING o TYPE REF TO lcl u TYPE REF TO lcl_sub i TYPE REF TO lif.
ENDCLASS.
CLASS lcl_sibling DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    METHODS run_sibling IMPORTING o TYPE REF TO lcl u TYPE REF TO lcl_sub i TYPE REF TO lif.
ENDCLASS.
CLASS lcl_friend DEFINITION.
  PUBLIC SECTION.
    METHODS run_friend IMPORTING o TYPE REF TO lcl u TYPE REF TO lcl_sub i TYPE REF TO lif.
ENDCLASS.
CLASS lcl_friend_sub DEFINITION INHERITING FROM lcl_friend.
  PUBLIC SECTION.
    METHODS run_friend_sub IMPORTING o TYPE REF TO lcl u TYPE REF TO lcl_sub i TYPE REF TO lif.
ENDCLASS.
CLASS lcl_friend_intf DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_friend.
    METHODS run_friend_intf IMPORTING o TYPE REF TO lcl u TYPE REF TO lcl_sub i TYPE REF TO lif.
ENDCLASS.
CLASS lcl_other DEFINITION.
  PUBLIC SECTION.
    METHODS run_other IMPORTING o TYPE REF TO lcl u TYPE REF TO lcl_sub i TYPE REF TO lif.
ENDCLASS.
`;

const methods: {[index: string]: string} = {
  lcl: "run",
  lcl_sub: "run_sub",
  lcl_sibling: "run_sibling",
  lcl_friend: "run_friend",
  lcl_friend_sub: "run_friend_sub",
  lcl_friend_intf: "run_friend_intf",
  lcl_other: "run_other",
};

/** the code is put into the method of "className", or behind START-OF-SELECTION */
function build(code: string, className?: string): string {
  let ret = definitions;
  for (const name of Object.keys(methods)) {
    ret += `CLASS ${name} IMPLEMENTATION.\n`;
    if (name === "lcl") {
      ret += "METHOD exp.\nENDMETHOD.\nMETHOD cha.\nENDMETHOD.\nMETHOD ret.\nENDMETHOD.\n";
    }
    ret += `METHOD ${methods[name]}.\n${name === className ? code : ""}\nENDMETHOD.\nENDCLASS.\n`;
  }
  ret += "FORM f CHANGING p.\nENDFORM.\nFORM g USING p.\nENDFORM.\n";
  if (className === undefined) {
    ret += `START-OF-SELECTION.
  DATA o TYPE REF TO lcl.
  DATA u TYPE REF TO lcl_sub.
  DATA i TYPE REF TO lif.
  DATA so TYPE ty_s.
  DATA dr TYPE REF TO ty_s.
  FIELD-SYMBOLS <fs> TYPE any.
  FIELD-SYMBOLS <row> TYPE ty_s.
${code}\n`;
  }
  return ret;
}

function messages(code: string, className?: string): string[] {
  return runProgram(build(code, className)).map(i => i.getMessage());
}

const constant = (name: string) => `"${name}" cannot be modified, it is readonly`;
const attribute = (name: string) => `"${name}" cannot be modified, it is readonly outside of its class`;

describe("syntax.ts, writing READ-ONLY attributes and constants of a class", () => {

  const outside: {code: string, name: string}[] = [
    {code: "o->ro = 1.", name: "ro"},
    {code: "o->ro += 1.", name: "ro"},
    {code: "CLEAR o->ro.", name: "ro"},
    {code: "ADD 1 TO o->ro.", name: "ro"},
    {code: "o->s-f = 1.", name: "s"},
    {code: "o->s-g+1(1) = 'a'.", name: "s"},
    {code: "o->txt+1(1) = 'a'.", name: "txt"},
    {code: "o->tab[ 1 ]-f = 1.", name: "tab"},
    {code: "o->tab[ 1 ] = so.", name: "tab"},
    {code: "APPEND so TO o->tab.", name: "tab"},
    {code: "INSERT so INTO TABLE o->tab.", name: "tab"},
    {code: "INSERT LINES OF o->tab INTO TABLE o->tab.", name: "tab"},
    {code: "COLLECT so INTO o->tab.", name: "tab"},
    {code: "DELETE o->tab INDEX 1.", name: "tab"},
    {code: "DELETE ADJACENT DUPLICATES FROM o->tab.", name: "tab"},
    {code: "MODIFY o->tab FROM so INDEX 1.", name: "tab"},
    {code: "SORT o->tab BY f.", name: "tab"},
    {code: "CLEAR o->tab[].", name: "tab"},
    {code: "LOOP AT o->tab INTO o->s.\nENDLOOP.", name: "s"},
    {code: "READ TABLE o->tab INTO o->s INDEX 1.", name: "s"},
    {code: "MOVE-CORRESPONDING so TO o->s.", name: "s"},
    {code: "GET REFERENCE OF so INTO o->dref.", name: "dref"},
    {code: "CREATE OBJECT o->ref.", name: "ref"},
    {code: "CREATE DATA o->dref.", name: "dref"},
    {code: "o->ref->ro = 1.", name: "ro"},
    {code: "CONCATENATE 'a' 'b' INTO o->str.", name: "str"},
    {code: "CONDENSE o->str.", name: "str"},
    {code: "SHIFT o->str LEFT.", name: "str"},
    {code: "TRANSLATE o->str TO UPPER CASE.", name: "str"},
    {code: "REPLACE 'a' IN o->str WITH 'b'.", name: "str"},
    {code: "FIND 'a' IN 'abc' MATCH OFFSET o->ro.", name: "ro"},
    {code: "DESCRIBE TABLE o->tab LINES o->ro.", name: "ro"},
    {code: "SPLIT 'a b' AT ' ' INTO so-g o->str.", name: "str"},
    {code: "o->sro = 1.", name: "sro"},
    {code: "lcl=>sro = 1.", name: "sro"},
    {code: "lcl_sub=>sro = 1.", name: "sro"},
    {code: "lcl=>lif~isro = 1.", name: "lif~isro"},
    {code: "u->ro = 1.", name: "ro"},
    {code: "o->aro = 1.", name: "aro"},
    {code: "o->lif~iro = 1.", name: "lif~iro"},
    {code: "i->iro = 1.", name: "iro"},
    {code: "CAST lcl( i )->ro = 1.", name: "ro"},
    {code: "NEW lcl( )->ro = 1.", name: "ro"},
    {code: "o->exp( IMPORTING e = o->ro ).", name: "ro"},
    {code: "o->cha( CHANGING ch = o->ro ).", name: "ro"},
    {code: "o->ret( RECEIVING r = o->ro ).", name: "ro"},
    {code: "CALL METHOD o->cha CHANGING ch = o->ro.", name: "ro"},
    {code: "CALL FUNCTION 'ZFOO' IMPORTING a = o->ro.", name: "ro"},
    {code: "CALL FUNCTION 'ZFOO' CHANGING a = o->ro.", name: "ro"},
    {code: "PERFORM f CHANGING o->ro.", name: "ro"},
  ];
  for (const t of outside) {
    it("error, outside of the class: " + t.code, () => {
      expect(messages(t.code)).to.deep.equal([attribute(t.name)]);
    });
  }

  const constants: {code: string, name: string, className?: string}[] = [
    {code: "lcl=>c = 1.", name: "c"},
    {code: "lcl=>cs-x = 1.", name: "cs"},
    {code: "o->c = 1.", name: "c"},
    {code: "o->cs-x = 1.", name: "cs"},
    {code: "o->ac = 1.", name: "ac"},
    {code: "o->lif~ic = 1.", name: "lif~ic"},
    {code: "i->ic = 1.", name: "ic"},
    {code: "lif=>ic = 1.", name: "ic"},
    {code: "NEW lcl( )->c = 1.", name: "c"},
    {code: "o->cha( CHANGING ch = lcl=>c ).", name: "c"},
    {code: "CALL FUNCTION 'ZFOO' IMPORTING a = lcl=>c.", name: "c"},
    {code: "CALL FUNCTION 'ZFOO' CHANGING a = o->c.", name: "c"},
    {code: "PERFORM f CHANGING lcl=>c.", name: "c"},
    {code: "me->c = 1.", name: "c", className: "lcl"},
    {code: "lcl=>cs-x = 1.", name: "cs", className: "lcl"},
    {code: "o->ac = 1.", name: "ac", className: "lcl"},
    {code: "o->c = 1.", name: "c", className: "lcl_friend"},
  ];
  for (const t of constants) {
    it(`error, constant, ${t.className ?? "outside of a class"}: ${t.code}`, () => {
      expect(messages(t.code, t.className)).to.deep.equal([constant(t.name)]);
    });
  }

  const otherClasses: {className: string, code: string, name: string}[] = [
    // the static type of the reference counts, also inside the class that declares the attribute
    {className: "lcl", code: "u->ro = 1.", name: "ro"},
    {className: "lcl", code: "lcl_sub=>sro = 1.", name: "sro"},
    {className: "lcl", code: "i->iro = 1.", name: "iro"},
    {className: "lcl_sub", code: "i->iro = 1.", name: "iro"},
    {className: "lcl_sibling", code: "u->ro = 1.", name: "ro"},
    {className: "lcl_sibling", code: "u->lif~iro = 1.", name: "lif~iro"},
    {className: "lcl_sibling", code: "lcl_sub=>lif~isro = 1.", name: "lif~isro"},
    {className: "lcl_friend", code: "u->ro = 1.", name: "ro"},
    {className: "lcl_friend", code: "lcl_sub=>sro = 1.", name: "sro"},
    {className: "lcl_friend", code: "i->iro = 1.", name: "iro"},
    {className: "lcl_other", code: "o->ro = 1.", name: "ro"},
    {className: "lcl_other", code: "o->lif~iro = 1.", name: "lif~iro"},
    {className: "lcl_other", code: "i->iro = 1.", name: "iro"},
  ];
  for (const t of otherClasses) {
    it(`error, in ${t.className}: ${t.code}`, () => {
      expect(messages(t.code, t.className)).to.deep.equal([attribute(t.name)]);
    });
  }

  const ok: {className?: string, code: string}[] = [
    {code: "o->rw = 1."},
    {code: "i->irw = 1."},
    {code: "o->ref->rw = 1."},
    {code: "o->dref->f = 1."},
    {code: "o->dref->* = so."},
    {code: "so-f = o->ro + lcl=>c."},
    {code: "ASSIGN o->ro TO <fs>."},
    {code: "ASSIGN lcl=>c TO <fs>."},
    {code: "GET REFERENCE OF o->s INTO dr."},
    {code: "LOOP AT o->tab ASSIGNING <row>.\nENDLOOP."},
    {code: "LOOP AT o->tab REFERENCE INTO dr.\nENDLOOP."},
    {code: "READ TABLE o->tab ASSIGNING <row> INDEX 1."},
    {code: "CALL FUNCTION 'ZFOO' TABLES t = o->tab."},
    {code: "PERFORM g USING o->ro."},
    {className: "lcl", code: "ro = 1."},
    {className: "lcl", code: "me->ro = 1."},
    {className: "lcl", code: "o->ro = 1."},
    {className: "lcl", code: "lcl=>sro = 1."},
    {className: "lcl", code: "lif~iro = 1."},
    {className: "lcl", code: "me->lif~iro = 1."},
    {className: "lcl", code: "o->lif~iro = 1."},
    {className: "lcl", code: "lcl=>lif~isro = 1."},
    {className: "lcl", code: "PERFORM f CHANGING me->ro."},
    {className: "lcl", code: "CALL FUNCTION 'ZFOO' CHANGING a = me->ro."},
    {className: "lcl_sub", code: "me->ro = 1."},
    {className: "lcl_sub", code: "o->ro = 1."},
    {className: "lcl_sub", code: "u->ro = 1."},
    {className: "lcl_sub", code: "lcl=>sro = 1."},
    {className: "lcl_sub", code: "lcl_sub=>sro = 1."},
    {className: "lcl_sub", code: "o->lif~iro = 1."},
    {className: "lcl_sub", code: "u->lif~iro = 1."},
    {className: "lcl_friend", code: "o->ro = 1."},
    {className: "lcl_friend", code: "lcl=>sro = 1."},
    {className: "lcl_friend", code: "o->lif~iro = 1."},
    {className: "lcl_friend", code: "o->aro = 1."},
    {className: "lcl_friend_sub", code: "o->ro = 1."},
    {className: "lcl_friend_intf", code: "o->ro = 1."},
  ];
  for (const t of ok) {
    it(`ok, ${t.className ?? "outside of a class"}: ${t.code}`, () => {
      expect(messages(t.code, t.className)).to.deep.equal([]);
    });
  }

});
