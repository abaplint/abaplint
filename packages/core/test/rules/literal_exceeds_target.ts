import {expect} from "chai";
import {MemoryFile, Registry} from "../../src";
import {LiteralExceedsTarget} from "../../src/rules";
import {testRule} from "./_utils";

testRule([
  {abap: "parser error.", cnt: 0},

  // a character literal longer than a target of type c
  {abap: `DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = 'ABCDE'.`, cnt: 1},
  {abap: `DATA lv_c1 TYPE c LENGTH 1.
lv_c1 = \`98\`.`, cnt: 1},
  {abap: `DATA lv_flag TYPE c VALUE 'XX'.`, cnt: 1},
  {abap: `CONSTANTS lc_code TYPE c LENGTH 2 VALUE 'ABC'.`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         pos TYPE c LENGTH 1,
       END OF ty_s.
DATA ls_s TYPE ty_s.
ls_s-pos = '99'.`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         pos TYPE c LENGTH 1,
       END OF ty_s.
DATA ls_s TYPE ty_s.
ls_s = VALUE #( pos = \`98\` ).`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         pos TYPE c LENGTH 1,
       END OF ty_s.
TYPES ty_t TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
DATA(lt_t) = VALUE ty_t( ( pos = 'A' ) ( pos = 'BC' ) ).`, cnt: 1},
  // a target of type n: another character than a digit, or too many digits
  {abap: `DATA lv_n10 TYPE n LENGTH 10.
lv_n10 = '*'.`, cnt: 1},
  {abap: `DATA lv_n12 TYPE n LENGTH 12 VALUE \`*\`.`, cnt: 1},
  {abap: `DATA lv_n3 TYPE n LENGTH 3.
lv_n3 = '1234'.`, cnt: 1},
  // a number out of range for type i
  {abap: `DATA lv_i TYPE i.
lv_i = 2147483648.`, cnt: 1},
  {abap: `DATA lv_i TYPE i VALUE -2147483649.`, cnt: 1},
  {abap: `DATA lv_i TYPE i.
lv_i = '3000000000'.`, cnt: 1},
  // a target of type d or t of another length, the empty literal included
  {abap: `DATA lv_date TYPE d.
lv_date = ''.`, cnt: 1},
  {abap: `DATA lv_date TYPE d.
lv_date = '2024'.`, cnt: 1},
  {abap: `DATA lv_time TYPE t VALUE \`\`.`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         adate TYPE d,
         atime TYPE t,
       END OF ty_s.
DATA ls_s TYPE ty_s.
ls_s = VALUE #( adate = \`\` atime = \`\` ).`, cnt: 2},
  // in a method
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    STATICS sv_flag TYPE c LENGTH 1 VALUE 'NO'.
    DATA lv_c2 TYPE c LENGTH 2.
    lv_c2 = 'ABC'.
  ENDMETHOD.
ENDCLASS.`, cnt: 2},

  // literals that fit
  {abap: `DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = 'ABC'.`, cnt: 0},
  {abap: `DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = 'AB   '.`, cnt: 0},
  {abap: `DATA lv_c1 TYPE c LENGTH 1.
lv_c1 = ''.`, cnt: 0},
  {abap: `DATA lv_c2 TYPE c LENGTH 2 VALUE 'I''m'.`, cnt: 1},
  {abap: `DATA lv_c3 TYPE c LENGTH 3 VALUE 'I''m'.`, cnt: 0},
  {abap: `DATA lv_n3 TYPE n LENGTH 3.
lv_n3 = '007'.`, cnt: 0},
  {abap: `DATA lv_n3 TYPE n LENGTH 3.
lv_n3 = '0042'.`, cnt: 0},
  {abap: `DATA lv_n3 TYPE n LENGTH 3 VALUE ''.`, cnt: 0},
  {abap: `DATA lv_i TYPE i.
lv_i = 2147483647.`, cnt: 0},
  {abap: `DATA lv_i TYPE i VALUE -2147483648.`, cnt: 0},
  {abap: `DATA lv_date TYPE d VALUE '00000000'.`, cnt: 0},
  {abap: `DATA lv_time TYPE t.
lv_time = '000000'.`, cnt: 0},
  // targets of other types, sources that are no literal
  {abap: `DATA lv_string TYPE string.
lv_string = 'ABCDE'.`, cnt: 0},
  {abap: `DATA lv_p TYPE p LENGTH 2 DECIMALS 0.
lv_p = 123456.`, cnt: 0},
  {abap: `DATA lv_value TYPE c LENGTH 5 VALUE 'ABCDE'.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = lv_value.`, cnt: 0},
  {abap: `CONSTANTS lc_value TYPE c LENGTH 5 VALUE 'ABCDE'.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = lc_value.`, cnt: 0},
  {abap: `DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = 'AB' && 'CD'.`, cnt: 0},
  {abap: `DATA lv_c1 TYPE c LENGTH 1.
lv_c1 = 98.`, cnt: 0},
], LiteralExceedsTarget);

// the option variables
testRule([
  // a variable, a component, a field symbol and a data reference component longer than the target
  {abap: `DATA lv_c10 TYPE c LENGTH 10.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = lv_c10.`, cnt: 1},
  {abap: `DATA lv_c10 TYPE c LENGTH 10.
DATA lv_c3 TYPE c LENGTH 3.
MOVE lv_c10 TO lv_c3.`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         short     TYPE c LENGTH 2,
         long_text TYPE c LENGTH 40,
       END OF ty_s.
DATA ls_row TYPE ty_s.
DATA ls_src TYPE ty_s.
ls_row-short = ls_src-long_text.`, cnt: 1},
  {abap: `DATA lv_c3 TYPE c LENGTH 3.
FIELD-SYMBOLS <lv_c10> TYPE c.
DATA lv_c10 TYPE c LENGTH 10.
ASSIGN lv_c10 TO <lv_c10>.
lv_c3 = <lv_c10>.`, cnt: 0},
  {abap: `DATA lv_c3 TYPE c LENGTH 3.
DATA lv_c10 TYPE c LENGTH 10.
FIELD-SYMBOLS <lv_c10> LIKE lv_c10.
ASSIGN lv_c10 TO <lv_c10>.
lv_c3 = <lv_c10>.`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         long_text TYPE c LENGTH 40,
       END OF ty_s.
DATA lr_s TYPE REF TO ty_s.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = lr_s->long_text.`, cnt: 1},
  {abap: `DATA lv_n10 TYPE n LENGTH 10.
DATA lv_n3 TYPE n LENGTH 3.
lv_n3 = lv_n10.`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         short TYPE c LENGTH 2,
       END OF ty_s.
DATA lv_c10 TYPE c LENGTH 10.
DATA(ls_s) = VALUE ty_s( short = lv_c10 ).`, cnt: 1},
  {abap: `CONSTANTS lc_value TYPE c LENGTH 5 VALUE 'ABCDE'.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = lc_value.`, cnt: 1},

  // not reported
  {abap: `DATA lv_c10 TYPE c LENGTH 10.
DATA lv_c3 TYPE c LENGTH 3.
lv_c10 = lv_c3.`, cnt: 0},
  {abap: `DATA lv_c3a TYPE c LENGTH 3.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = lv_c3a.`, cnt: 0},
  {abap: `DATA lv_c10 TYPE c LENGTH 10.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = lv_c10(3).
lv_c3 = lv_c10+2(3).`, cnt: 0},
  {abap: `DATA lv_c10 TYPE c LENGTH 10.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = CONV #( lv_c10 ).`, cnt: 0},
  {abap: `DATA lv_string TYPE string.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = lv_string.`, cnt: 0},
  {abap: `DATA lv_c10 TYPE c LENGTH 10.
DATA lv_string TYPE string.
lv_string = lv_c10.`, cnt: 0},
  {abap: `DATA lv_c10 TYPE c LENGTH 10.
DATA lv_n3 TYPE n LENGTH 3.
DATA lv_n10 TYPE n LENGTH 10.
DATA lv_c3 TYPE c LENGTH 3.
lv_n3 = lv_c10.
lv_c3 = lv_n10.`, cnt: 0},
  {abap: `DATA lv_c10 TYPE c LENGTH 10.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = lv_c10 && ''.`, cnt: 0},
  {abap: `DATA lv_c10 TYPE c LENGTH 10.
DATA lv_void TYPE zvoid_type.
lv_void = lv_c10.`, cnt: 0},
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run IMPORTING iv_value TYPE clike.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA lv_c3 TYPE c LENGTH 3.
    lv_c3 = iv_value.
  ENDMETHOD.
ENDCLASS.`, cnt: 0},
], LiteralExceedsTarget, {variables: true}, "test literal_exceeds_target rule, option variables");

describe("Rule: literal_exceeds_target, option variables, message", () => {
  it("names the source and both types", () => {
    const file = new MemoryFile("zfoo.prog.abap", `DATA lv_c10 TYPE c LENGTH 10.
DATA lv_c3 TYPE c LENGTH 3.
lv_c3 = lv_c10.`);
    const reg = new Registry().addFile(file).parse();
    const rule = new LiteralExceedsTarget();
    rule.setConfig({severity: rule.getConfig().severity, exclude: [], variables: true});
    const issues = rule.initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("lv_c10 of type c LENGTH 10 is truncated to c LENGTH 3");
    expect(issues[0].getStart().getRow()).to.equal(3);
    expect(issues[0].getStart().getCol()).to.equal(9);
  });
});

describe("Rule: literal_exceeds_target, int1 and int2 of the DDIC", () => {
  const dtel = (name: string, dataType: string, length: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>data element</DDTEXT>
    <DATATYPE>${dataType}</DATATYPE>
    <LENG>${length}</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;

  function run(abap: string) {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zint1.dtel.xml", dtel("ZINT1", "INT1", "000003")));
    reg.addFile(new MemoryFile("zint2.dtel.xml", dtel("ZINT2", "INT2", "000005")));
    reg.addFile(new MemoryFile("zfoo.prog.abap", abap));
    reg.parse();
    return new LiteralExceedsTarget().initialize(reg).run(reg.getObject("PROG", "ZFOO")!);
  }

  it("reports a number out of range", () => {
    const issues = run(`DATA lv_one TYPE zint1.
DATA lv_two TYPE zint2.
lv_one = 256.
lv_one = -1.
lv_two = 32768.`);
    expect(issues.length).to.equal(3);
    expect(issues[0].getMessage()).to.equal("256 is out of range for type int1, 0 to 255");
  });

  it("takes the boundaries", () => {
    const issues = run(`DATA lv_one TYPE zint1.
DATA lv_two TYPE zint2.
lv_one = 255.
lv_one = 0.
lv_two = -32768.
lv_two = 32767.`);
    expect(issues.length).to.equal(0);
  });
});

describe("Rule: literal_exceeds_target, message and position", () => {
  it("names the literal and the target type", () => {
    const file = new MemoryFile("zfoo.prog.abap", `DATA lv_n10 TYPE n LENGTH 10.
lv_n10 = '*'.`);
    const reg = new Registry().addFile(file).parse();
    const issues = new LiteralExceedsTarget().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`"*" is no value of n LENGTH 10, only digits are admissible`);
    expect(issues[0].getStart().getRow()).to.equal(2);
    expect(issues[0].getStart().getCol()).to.equal(10);
  });
});
