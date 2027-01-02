import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Version} from "../../../src/version";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

const TOP = `REPORT zfoobar.
TYPES: BEGIN OF ty_row, a TYPE i, b TYPE c LENGTH 4, END OF ty_row.
TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING p TYPE i OPTIONAL CHANGING q TYPE i OPTIONAL.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
DATA a TYPE i.
DATA row TYPE ty_row.
DATA rows TYPE ty_rows.
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA c TYPE c LENGTH 10.
DATA str TYPE string.
DATA ref TYPE REF TO i.
FIELD-SYMBOLS <f> TYPE i.
FIELD-SYMBOLS <row> TYPE ty_row.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <rows> TYPE ty_rows.
FIELD-SYMBOLS <ref> TYPE REF TO i.
FIELD-SYMBOLS <a-b> TYPE i.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
`;

function parse(abap: string): Registry {
  const config = Config.getDefault(Version.v816).get();
  config.rules = {"check_syntax": true, "parser_error": true};
  return new Registry(new Config(JSON.stringify(config)))
    .addFile(new MemoryFile("zfoobar.prog.abap", TOP + abap)).parse() as Registry;
}

function run(abap: string): string[] {
  return parse(abap).findIssues().map(i => i.getMessage());
}

/** the names of the variables in all scopes, and the names found by the references */
function names(abap: string): {declared: string[], referenced: string[]} {
  const reg = parse(abap);
  const declared: string[] = [];
  const referenced: string[] = [];
  const walk = (node: ISpaghettiScopeNode) => {
    if (node.getIdentifier().filename === "zfoobar.prog.abap") {
      declared.push(...Object.keys(node.getData().vars), ...Object.values(node.getData().vars).map(v => v.getName()));
      referenced.push(...node.getData().references.map(r => r.resolved?.getName() ?? "void"));
    }
    node.getChildren().forEach(walk);
  };
  walk(new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti.getTop());
  return {declared, referenced};
}

const FIELD_SYMBOLS = [
  "ASSIGN a TO !<f>.",
  "ASSIGN !<f> TO <any>.",
  "ASSIGN !<row>-a TO !<f>.",
  "ASSIGN COMPONENT 1 OF STRUCTURE !<row> TO !<f>.",
  "ASSIGN !<ref>->* TO !<f>.",
  "ASSIGN a TO !<a-b>.",
  "!<a-b> = a.",
  "!<f> = 1.",
  "a = !<f>.",
  "a = !<f> + !<f> * 2.",
  "a = - !<f>.",
  "!<f> += 1.",
  "!<row>-a = !<row>-a.",
  "c = !<c>+1(2).",
  "!<c>+1(2) = 'ab'.",
  "!<ref>->* = !<ref>->*.",
  "!<rows>[] = !<rows>[].",
  "a = !<rows>[ 1 ]-a.",
  "a = lines( !<rows> ).",
  "CLEAR: !<f>, !<row>-a.",
  "UNASSIGN !<f>.",
  "IF !<f> IS ASSIGNED AND !<f> IS NOT ASSIGNED AND !<f> = 1. ENDIF.",
  "a = COND #( WHEN !<f> IS ASSIGNED THEN !<f> ).",
  "LOOP AT tab ASSIGNING !<f>. ENDLOOP.",
  "LOOP AT !<rows> ASSIGNING !<row> WHERE a = !<f>. ENDLOOP.",
  "LOOP AT tab INTO !<f>. ENDLOOP.",
  "LOOP AT tab REFERENCE INTO !<ref>. ENDLOOP.",
  "READ TABLE tab ASSIGNING !<f> INDEX 1.",
  "READ TABLE tab REFERENCE INTO !<ref> INDEX 1.",
  "APPEND INITIAL LINE TO tab ASSIGNING !<f>.",
  "INSERT 1 INTO TABLE tab ASSIGNING !<f>.",
  "MODIFY tab FROM 1 INDEX 1 ASSIGNING !<f>.",
  "SORT !<rows> BY a.",
  "str = |{ !<f> } { !<f> WIDTH = !<f> }|.",
  "str = !<c> && !<c>.",
  "WRITE !<f>.",
  "WRITE AT !<f> c.",
  "GET REFERENCE OF !<f> INTO !<ref>.",
  "ref = REF #( !<f> ).",
  "row = VALUE #( a = !<f> ).",
  "MOVE-CORRESPONDING !<row> TO !<row>.",
  "lcl=>m( !<f> ).",
  "lcl=>m( EXPORTING p = !<f> CHANGING q = !<f> ).",
  "CALL METHOD lcl=>m EXPORTING p = !<f> CHANGING q = !<f>.",
  "DATA z LIKE !<f>.",
  "SELECT * FROM t000 INTO TABLE !<tab>.",
  "SELECT * FROM t000 INTO TABLE @!<tab>.",
  "SELECT SINGLE mandt FROM t000 WHERE mandt = @!<c> INTO @!<c>.",
  "SELECT SINGLE mandt FROM t000 WHERE mandt IN ( @!<c>, @!c ) INTO @c.",
  "FIELD-SYMBOLS !<z> TYPE i. <z> = 1. !<z> = 1.",
  "FIELD-SYMBOLS <z> TYPE i. !<z> = 1.",
  "FIELD-SYMBOLS !<abcdefghijabcdefghijabcdefgh> TYPE i.",
  "tab = VALUE #( FOR !<z> IN tab ( <z> ) ).",
  "tab = VALUE #( FOR <z> IN tab ( !<z> ) ).",
  "a = REDUCE i( INIT !x = 0 FOR <z> IN tab NEXT x = x + !<z> ).",
  "a = REDUCE i( INIT x = 0 FOR <z> IN tab NEXT !x = x + <z> ).",
  "LOOP AT rows ASSIGNING !<row> GROUP BY <row>-a. LOOP AT GROUP !<row> ASSIGNING <row>. ENDLOOP. ENDLOOP.",
  // in ABAP SQL and SELECT-OPTIONS the escape character is possible inside the parentheses of a dynamic name
  "SELECT SINGLE * FROM (!c) INTO <any>.",
  "SELECT SINGLE * FROM (!<c>) INTO <any>.",
  "SELECT * FROM t000 INTO TABLE <tab> WHERE (!<c>).",
  "SELECT mandt FROM t000 INTO TABLE <tab> GROUP BY (!<c>) ORDER BY (!<c>).",
  "DELETE FROM t000 WHERE (!<c>).",
  "UPDATE t000 SET mtext = 'a' WHERE (!<c>).",
  "UPDATE (!c) SET mtext = 'a'.",
  "SELECT-OPTIONS so FOR (!c).",
];

const FORMS = [
  "FORM f USING !changing CHANGING !using. using = changing. ENDFORM.",
  "FORM f USING !p. a = p + !p. ENDFORM.",
  "FORM f USING p. a = !p. ENDFORM.",
  "FORM f USING !p TYPE i. a = p. !p = a. ENDFORM.",
  "FORM f USING !p TYPE i !q TYPE c. p = 1. !q = 'a'. ENDFORM.",
  "FORM f USING !p LIKE sy-index. p = 1. ENDFORM.",
  "FORM f USING !p LIKE !sy-index. p = 1. ENDFORM.",
  "FORM f USING !p TYPE !i. p = 1. ENDFORM.",
  "FORM f USING !p STRUCTURE row. p-a = 1. !p-a = 1. ENDFORM.",
  "FORM f USING !p STRUCTURE !row. p-a = 1. ENDFORM.",
  "FORM f USING !p TYPE REF TO lcl. p->m( ). !p->m( ). ENDFORM.",
  "FORM f CHANGING !p TYPE i. p = 1. !p = 1. ENDFORM.",
  "FORM f TABLES !p. CLEAR p. CLEAR !p[]. ENDFORM.",
  "FORM f TABLES !p STRUCTURE row. p-a = 1. !p-a = 1. ENDFORM.",
  "FORM f TABLES !p TYPE ty_rows. p-a = 1. !p-a = 1. ENDFORM.",
  "FORM f TABLES !p USING !q CHANGING !r. p = q. r = 1. ENDFORM.",
  "FORM f USING !VALUE(p) TYPE i. p = 1. ENDFORM.",
  "FORM f CHANGING !VALUE(p) TYPE i. p = 1. ENDFORM.",
  "FORM f USING !value TYPE i. value = 1. ENDFORM.",
  "FORM f USING !type TYPE i. type = 1. ENDFORM.",
  "FORM f USING p !type. type = 1. ENDFORM.",
  "FORM f USING p !TYPE i. type = 1. i = 1. ENDFORM.",
  "FORM f USING !p !like !structure. like = structure. ENDFORM.",
  "FORM f USING !raising. raising = 1. ENDFORM.",
  "FORM f TABLES !tables. CLEAR tables. ENDFORM.",
  "FORM f USING !p RAISING cx_static_check. p = 1. ENDFORM.",
  "PERFORM f USING !a. FORM f USING !p TYPE i. p = 1. ENDFORM.",
  "PERFORM f USING !<f> CHANGING !<f>. FORM f USING !p TYPE i CHANGING !q TYPE i. q = p. ENDFORM.",
];

describe("syntax, the escape character in front of field symbols and FORM parameters", () => {
  for (const abap of [...FIELD_SYMBOLS, ...FORMS]) {
    it(abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const parserErrors = [
    "ASSIGN a TO ! <f>.",
    "ASSIGN a TO !!<f>.",
    "ASSIGN a TO <!f>.",
    "ASSIGN a TO <f!>.",
    "a = ! <f>.",
    "a = !!<f>.",
    "a = <row>-!a.",
    "a = -!<f>.",
    "FIELD-SYMBOLS ! <z> TYPE i.",
    "FIELD-SYMBOLS !!<z> TYPE i.",
    "ASSIGN a TO FIELD-SYMBOL(!<z>).",
    "LOOP AT tab ASSIGNING FIELD-SYMBOL(!<z>).",
    "FORM f USING ! p.",
    "FORM f USING !!p.",
    "FORM f USING p!q.",
    "FORM f USING VALUE(!p).",
    "FORM f USING VALUE(!p) TYPE i.",
    "FORM f CHANGING VALUE(!p) TYPE i.",
    "FORM f USING !VALUE(!p).",
    "FORM f USING !VALUE (p).",
    "FORM f !USING p.",
  ];
  for (const abap of parserErrors) {
    it("not possible: " + abap, () => {
      expect(run(abap).join("\n")).to.contain("parser error");
    });
  }

  const notPossibleHere: [string, string][] = [
    ["ASSIGN (!c) TO <f>.", "!c"],
    ["ASSIGN (!<c>) TO <f>.", "!<c>"],
    ["ASSIGN (!<row>-b) TO <f>.", "!<row>-b"],
    ["PERFORM (!<c>) IN PROGRAM zfoo.", "!<c>"],
    ["SORT rows BY (!<c>).", "!<c>"],
    ["CREATE DATA ref TYPE (!<c>).", "!<c>"],
    ["LOOP AT rows ASSIGNING <row> WHERE (!<c>). ENDLOOP.", "!<c>"],
    ["MODIFY (!<c>) FROM <any>.", "!<c>"],
    ["INSERT (!c) FROM <any>.", "!c"],
    ["DELETE FROM (!c) WHERE mandt = '1'.", "!c"],
    ["c = c+!<f>(2).", "!<f>"],
    ["c = c+2(!<f>).", "!<f>"],
    ["c = c+!a(2).", "!a"],
    ["c+!<f>(2) = 'a'.", "!<f>"],
    ["WRITE AT /5(!<f>) c.", "!<f>"],
  ];
  for (const [abap, name] of notPossibleHere) {
    it("not possible: " + abap, () => {
      expect(run(abap)).to.deep.equal([`The escape character is not possible here, "${name}"`]);
    });
  }

  const messages: [string, string][] = [
    ["ASSIGN a TO !<nope>.", `"<nope>" not found, FSTarget`],
    ["!<nope> = 1.", `"<nope>" not found, Target`],
    ["a = !<nope>.", `"<nope>" not found, SourceFieldSymbol`],
    ["UNASSIGN !<nope>.", `"<nope>" not found, Unassign`],
    ["ASSIGN row TO !<f>.", `The type "ty_row" does not fit the type "i" of field symbol "<f>"`],
    ["FIELD-SYMBOLS !<f> TYPE i.", `Variable name "<f>" already defined`],
    ["tab = VALUE #( FOR !<f> IN tab ( 1 ) ).", `Variable <f> already defined`],
    ["tab = VALUE #( FOR !<z> IN tab ( 1 ) ). FIELD-SYMBOLS <z> TYPE i.", `Variable name "<z>" already defined`],
    ["FIELD-SYMBOLS !<abcdefghijabcdefghijabcdefghi> TYPE i.", `FIELD-SYMBOLS name too long, <abcdefghijabcdefghijabcdefghi>`],
    ["a = REDUCE i( INIT !x = 0 FOR <z> IN tab NEXT a = 1 ).", `INIT variable x must be assigned behind NEXT`],
    ["FORM f USING p !p. ENDFORM.", `Variable name "p" already defined`],
    ["FORM f USING !p CHANGING p. ENDFORM.", `Variable name "p" already defined`],
    ["FORM f USING !p. DATA p TYPE i. ENDFORM.", `Variable name "p" already defined`],
  ];
  for (const [abap, message] of messages) {
    it("message: " + abap, () => {
      expect(run(abap)).to.deep.equal([message]);
    });
  }

  it("the names in the scope do not contain the escape character", () => {
    const {declared, referenced} = names(`
FIELD-SYMBOLS !<z> TYPE i.
ASSIGN a TO !<z>.
FORM f TABLES !t USING !changing !VALUE(v) TYPE i CHANGING !p-q.
  changing = !v.
  !changing = v.
  p-q = 1.
  CLEAR !t.
ENDFORM.`);
    expect(declared).to.include.members(["<Z>", "<z>", "T", "t", "CHANGING", "changing", "V", "v", "P-Q", "p-q"]);
    expect([...declared, ...referenced].filter(n => n.includes("!"))).to.deep.equal([]);
    expect(referenced.filter(n => n === "changing")).to.have.lengthOf(2);
    expect(referenced.filter(n => n === "v")).to.have.lengthOf(2);
    expect(referenced).to.include.members(["<z>", "t", "p-q"]);
  });
});
