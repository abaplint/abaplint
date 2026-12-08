import {expect} from "chai";
import {InlineGenericSource} from "../../src/rules";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {testRule, testRuleFix} from "./_utils";

function method(typing: string, body: string): string {
  return `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m ${typing}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
${body}
  ENDMETHOD.
ENDCLASS.`;
}

// a static method with the given parameters, called from START-OF-SELECTION
function calls(typing: string, body: string): string {
  return `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m ${typing}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
${body}`;
}

const tests = [
  {abap: "parser error.", cnt: 0},

  // generic parameter or field symbol as the whole source
  {abap: method("IMPORTING iv TYPE clike", `    DATA(lv) = iv.`), cnt: 1, fix: true},
  {abap: method("IMPORTING iv TYPE csequence", `    DATA(lv) = iv.`), cnt: 1, fix: true},
  {abap: method("IMPORTING iv TYPE xsequence", `    DATA(lv) = iv.`), cnt: 1, fix: true},
  {abap: method("IMPORTING iv TYPE clike", `    FINAL(lv) = iv.`), cnt: 1, fix: true},
  {abap: method("CHANGING cv TYPE csequence", `    DATA(lv) = cv.`), cnt: 1},
  {abap: method("EXPORTING ev TYPE clike", `    DATA(lv) = ev.`), cnt: 1},
  {abap: method("IMPORTING iv TYPE clike iv2 TYPE csequence", `    DATA(lv) = iv.
    DATA(lv2) = iv2.`), cnt: 2},
  {abap: `FIELD-SYMBOLS <fs> TYPE csequence.
DATA(lv) = <fs>.`, cnt: 1, fix: true},
  {abap: method("IMPORTING iv TYPE clike", `    ASSIGN iv TO FIELD-SYMBOL(<fs>).
    DATA(lv) = <fs>.`), cnt: 1},
  {abap: `FORM foo USING p TYPE clike.
  DATA(lv) = p.
ENDFORM.`, cnt: 1},

  // the type is fixed deliberately, or the variable is declared
  {abap: method("IMPORTING iv TYPE clike", `    DATA(lv) = CONV string( iv ).`), cnt: 0},
  {abap: method("IMPORTING iv TYPE clike", `    FINAL(lv) = CONV string( iv ).`), cnt: 0},
  {abap: method("IMPORTING iv TYPE xsequence", `    DATA(lv) = CONV xstring( iv ).`), cnt: 0},
  {abap: method("IMPORTING iv TYPE clike", `    DATA lv TYPE string.
    lv = iv.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE clike", `    DATA(lv) = iv ##TYPE.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE clike", `    DATA(lv) = iv ##type.`), cnt: 0},

  // fully typed sources
  {abap: method("IMPORTING iv TYPE string", `    DATA(lv) = iv.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE c", `    DATA lv_c TYPE c LENGTH 10.
    DATA(lv) = lv_c.`), cnt: 0},
  {abap: method("IMPORTING it TYPE string_table", `    DATA(lt) = it.
    LOOP AT it INTO DATA(lv).
    ENDLOOP.
    READ TABLE it INTO DATA(lv2) INDEX 1.`), cnt: 0},
  {abap: `FIELD-SYMBOLS <fs> TYPE string.
DATA(lv) = <fs>.`, cnt: 0},

  // the source is not just the generic operand
  {abap: method("IMPORTING iv TYPE clike", `    DATA(lv) = iv && |x|.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE clike", `    DATA(lv) = |{ iv }|.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE clike", `    DATA(lv) = iv+1(2).`), cnt: 0},
  {abap: method("IMPORTING iv TYPE clike", `    DATA(lv) = strlen( iv ).`), cnt: 0},

  // generic types the system does not make concrete are a syntax error, check_syntax reports them
  {abap: method("IMPORTING iv TYPE any", `    DATA(lv) = iv.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE data", `    DATA(lv) = iv.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE simple", `    DATA(lv) = iv.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE c", `    DATA(lv) = iv.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE n", `    DATA(lv) = iv.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE x", `    DATA(lv) = iv.`), cnt: 0},
  // the system makes these concrete with a warning, check_syntax reports them as an error today
  {abap: method("IMPORTING iv TYPE numeric", `    DATA(lv) = iv.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE decfloat", `    DATA(lv) = iv.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE p", `    DATA(lv) = iv.`), cnt: 0},
  {abap: method("IMPORTING iv TYPE REF TO data", `    DATA(lv) = iv->*.`), cnt: 0},
  {abap: method("IMPORTING it TYPE ANY TABLE", `    DATA(lt) = it.`), cnt: 0},

  // an inline declaration at a generic EXPORTING formal parameter of a method call
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m EXPORTING ev TYPE clike.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    m( IMPORTING ev = DATA(lv) ).
  ENDMETHOD.
ENDCLASS.`, cnt: 1},
  {abap: calls("EXPORTING ev TYPE clike ev2 TYPE i", `    lcl=>m( IMPORTING ev = DATA(lv) ev2 = DATA(lv2) ).`), cnt: 1},
  {abap: calls("EXPORTING ev TYPE csequence", `    lcl=>m( IMPORTING ev = DATA(lv) ).`), cnt: 1},
  {abap: calls("EXPORTING ev TYPE clike", `    lcl=>m( IMPORTING ev = DATA(lv) ) ##TYPE.`), cnt: 0},
  {abap: calls("EXPORTING ev TYPE clike", `    DATA lv TYPE string.
    lcl=>m( IMPORTING ev = lv ).`), cnt: 0},
  {abap: calls("EXPORTING ev TYPE string", `    lcl=>m( IMPORTING ev = DATA(lv) ).`), cnt: 0},

  // CONV # at a generic IMPORTING formal parameter of a method call
  {abap: calls("IMPORTING iv TYPE clike", `    DATA lv_p TYPE p LENGTH 10 DECIMALS 2.
    lcl=>m( iv = CONV #( lv_p ) ).`), cnt: 1},
  {abap: calls("IMPORTING iv TYPE clike", `    DATA lv_p TYPE p LENGTH 10 DECIMALS 2.
    lcl=>m( CONV #( lv_p ) ).`), cnt: 1},
  {abap: calls("IMPORTING iv TYPE clike iv2 TYPE i", `    DATA lv_p TYPE p LENGTH 10 DECIMALS 2.
    lcl=>m( EXPORTING iv = CONV #( lv_p ) iv2 = CONV #( lv_p ) ).`), cnt: 1},
  {abap: calls("IMPORTING iv TYPE clike", `    DATA lv_p TYPE p LENGTH 10 DECIMALS 2.
    lcl=>m( iv = CONV string( lv_p ) ).`), cnt: 0},
  {abap: calls("IMPORTING iv TYPE string", `    DATA lv_p TYPE p LENGTH 10 DECIMALS 2.
    lcl=>m( iv = CONV #( lv_p ) ).`), cnt: 0},
  {abap: calls("IMPORTING iv TYPE clike", `    DATA lv_p TYPE p LENGTH 10 DECIMALS 2.
    lcl=>m( iv = CONV #( lv_p ) ) ##TYPE.`), cnt: 0},
];

testRule(tests, InlineGenericSource);

const fixes = [
  {
    input: method("IMPORTING iv TYPE clike", `    DATA(lv) = iv.`),
    output: method("IMPORTING iv TYPE clike", `    DATA(lv) = CONV string( iv ).`),
  },
  {
    input: method("IMPORTING iv TYPE csequence", `    FINAL(lv) = iv.`),
    output: method("IMPORTING iv TYPE csequence", `    FINAL(lv) = CONV string( iv ).`),
  },
  {
    input: method("IMPORTING iv TYPE xsequence", `    DATA(lv) = iv.`),
    output: method("IMPORTING iv TYPE xsequence", `    DATA(lv) = CONV xstring( iv ).`),
  },
  {
    input: `FIELD-SYMBOLS <fs> TYPE clike.
DATA(lv) = <fs>.`,
    output: `FIELD-SYMBOLS <fs> TYPE clike.
DATA(lv) = CONV string( <fs> ).`,
  },
];

testRuleFix(fixes, InlineGenericSource);

describe("Rule inline_generic_source, message and position", () => {
  it("names the fixed type, the generic type and the variable", () => {
    const abap = method("IMPORTING url TYPE clike", `    DATA(lv_url) = url.`);
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const issues = new InlineGenericSource().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(
      `The fixed type STRING is used for the generic type CLIKE of "url", declare "lv_url" with a type or use CONV`);
    expect(issues[0].getStart().getRow()).to.equal(7);
    expect(issues[0].getStart().getCol()).to.equal(10);
  });
});

describe("Rule inline_generic_source, a generic formal parameter of a method call", () => {
  function run(abap: string) {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    return new InlineGenericSource().initialize(reg).run(reg.getFirstObject()!);
  }

  it("an inline declaration at an EXPORTING formal parameter", () => {
    const issues = run(calls("EXPORTING url TYPE clike", `    lcl=>m( IMPORTING url = DATA(lv_url) ).`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      `The fixed type STRING is used for the generic type CLIKE of "url", declare "lv_url" with a type`]);
    expect(issues[0].getStart().getRow()).to.equal(11);
    expect(issues[0].getStart().getCol()).to.equal(34);
  });

  it("CONV # at an IMPORTING formal parameter", () => {
    const issues = run(calls("IMPORTING v1 TYPE clike", `    DATA lv_quan TYPE p LENGTH 10 DECIMALS 2.
    lcl=>m( v1 = CONV #( lv_quan ) ).`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      `The fixed type STRING is used for the generic type CLIKE of "v1", name the type in CONV`]);
    expect(issues[0].getStart().getRow()).to.equal(12);
    expect(issues[0].getStart().getCol()).to.equal(23);
  });
});
