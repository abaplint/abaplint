import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {TimestamplToTimestamp} from "../../src/rules";
import {testRule} from "./_utils";

const tests = [
  // void DDIC types, decided by name
  {abap: `DATA lv_tsl TYPE timestampl.
DATA lv_ts TYPE timestamp.
lv_ts = lv_tsl.`, cnt: 1},
  {abap: `DATA lv_tsl TYPE tzntstmpl.
DATA lv_s TYPE tzntstmps.
lv_s = lv_tsl.`, cnt: 1},
  {abap: `DATA lv_tsl TYPE p LENGTH 11 DECIMALS 7.
DATA lv_ts TYPE p LENGTH 8 DECIMALS 0.
lv_ts = lv_tsl.`, cnt: 1},
  {abap: `TYPES ty_long TYPE p LENGTH 11 DECIMALS 7.
DATA lv_tsl TYPE ty_long.
DATA lv_ts TYPE timestamp.
lv_ts = lv_tsl.`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         changed TYPE timestampl,
       END OF ty_s.
DATA ls_s TYPE ty_s.
DATA lv_ts TYPE timestamp.
lv_ts = ls_s-changed.`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         changed TYPE timestamp,
       END OF ty_s.
DATA ls_s TYPE ty_s.
DATA lv_tsl TYPE timestampl.
ls_s-changed = lv_tsl.`, cnt: 1},
  {abap: `CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get_timestampl RETURNING VALUE(rv_tsl) TYPE timestampl.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
  METHOD get_timestampl.
    GET TIME STAMP FIELD rv_tsl.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_s TYPE tzntstmps.
  lv_s = lcl_foo=>get_timestampl( ).`, cnt: 1},
  {abap: `CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    METHODS get_timestampl RETURNING VALUE(rv_tsl) TYPE timestampl.
    METHODS run.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
  METHOD get_timestampl.
    GET TIME STAMP FIELD rv_tsl.
  ENDMETHOD.
  METHOD run.
    DATA lv_s TYPE tzntstmps.
    lv_s = get_timestampl( ).
  ENDMETHOD.
ENDCLASS.`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         changed TYPE timestamp,
       END OF ty_s.
DATA lv_tsl TYPE timestampl.
DATA(ls_s) = VALUE ty_s( changed = lv_tsl ).`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         changed TYPE timestamp,
       END OF ty_s.
TYPES ty_t TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
DATA lv_tsl TYPE timestampl.
DATA lt_t TYPE ty_t.
lt_t = VALUE #( ( changed = lv_tsl ) ).`, cnt: 1},
  {abap: `CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING VALUE(iv_ts) TYPE timestamp.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_tsl TYPE timestampl.
  lcl_foo=>bar( iv_ts = lv_tsl ).
  lcl_foo=>bar( lv_tsl ).`, cnt: 2},

  // not reported
  {abap: `CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING iv_ts TYPE timestamp.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_ts TYPE timestamp.
  lcl_foo=>bar( lv_ts ).`, cnt: 0},
  {abap: `DATA lv_tsl TYPE timestampl.
DATA lv_ts TYPE timestamp.
lv_ts = cl_abap_tstmp=>move_to_short( lv_tsl ).`, cnt: 0},
  {abap: `DATA lv_tsl TYPE timestampl.
DATA lv_ts TYPE timestamp.
lv_ts = CONV timestamp( lv_tsl ).`, cnt: 0},
  {abap: `DATA lv_ts TYPE timestamp.
DATA lv_ts2 TYPE timestamp.
lv_ts2 = lv_ts.`, cnt: 0},
  {abap: `DATA lv_tsl TYPE timestampl.
DATA lv_tsl2 TYPE timestampl.
lv_tsl2 = lv_tsl.`, cnt: 0},
  {abap: `DATA lv_ts TYPE timestamp.
DATA lv_tsl TYPE timestampl.
lv_tsl = lv_ts.`, cnt: 0},
  {abap: `DATA lv_p TYPE p LENGTH 11 DECIMALS 2.
DATA lv_ts TYPE timestamp.
lv_ts = lv_p.`, cnt: 0},
  {abap: `DATA lv_tsl TYPE timestampl.
DATA lv_p TYPE p LENGTH 10 DECIMALS 0.
lv_p = lv_tsl.`, cnt: 0},
  {abap: `DATA lv_tsl TYPE timestampl.
DATA lv_x TYPE zunknown_ts.
lv_x = lv_tsl.`, cnt: 0},
  {abap: `DATA lv_tsl TYPE timestampl.
DATA lv_x TYPE some_void_type.
lv_x = lv_tsl.`, cnt: 0},
  {abap: `DATA lv_tsl TYPE timestampl.
DATA(lv_x) = lv_tsl.`, cnt: 0},
  {abap: `TYPES timestamp TYPE string.
DATA lv_tsl TYPE timestampl.
DATA lv_x TYPE timestamp.
lv_x = lv_tsl.`, cnt: 0},
];

testRule(tests, TimestamplToTimestamp);

describe("Rule: timestampl_to_timestamp, DDIC data elements", () => {
  const dtel = (name: string, leng: string, decimals: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>data element</DDTEXT>
    <DATATYPE>DEC</DATATYPE>
    <LENG>${leng}</LENG>
    <DECIMALS>${decimals}</DECIMALS>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;

  function run(abap: string, more: {filename: string, contents: string}[] = []) {
    const reg = new Registry();
    more.forEach(f => reg.addFile(new MemoryFile(f.filename, f.contents)));
    reg.addFile(new MemoryFile("zlong_ts.dtel.xml", dtel("ZLONG_TS", "000021", "000007")));
    reg.addFile(new MemoryFile("zshort_ts.dtel.xml", dtel("ZSHORT_TS", "000015", "000000")));
    reg.addFile(new MemoryFile("zamount.dtel.xml", dtel("ZAMOUNT", "000015", "000002")));
    reg.addFile(new MemoryFile("zfoobar.prog.abap", abap));
    return reg.parse().findIssues().filter(issue => issue.getKey() === new TimestamplToTimestamp().getMetadata().key);
  }

  it("long to short data element", () => {
    expect(run(`DATA lv_l TYPE zlong_ts.
DATA lv_s TYPE zshort_ts.
lv_s = lv_l.`).length).to.equal(1);
  });

  it("long data element to void short name", () => {
    expect(run(`DATA lv_l TYPE zlong_ts.
DATA lv_s TYPE timestamp.
lv_s = lv_l.`).length).to.equal(1);
  });

  it("TIMESTAMPL on a domain without DECIMALS", () => {
    const doma = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>TZNTSTMPL</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>DEC</DATATYPE>
    <LENG>000021</LENG>
   </DD01V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const tsl = dtel("TIMESTAMPL", "000021", "000007").replace("<DATATYPE>", "<DOMNAME>TZNTSTMPL</DOMNAME>\n    <REFKIND>D</REFKIND>\n    <DATATYPE>");
    expect(run(`DATA lv_l TYPE timestampl.
DATA lv_s TYPE zshort_ts.
lv_s = lv_l.`, [{filename: "tzntstmpl.doma.xml", contents: doma}, {filename: "timestampl.dtel.xml", contents: tsl}]).length)
      .to.equal(1);
  });

  it("other packed data element", () => {
    expect(run(`DATA lv_l TYPE zlong_ts.
DATA lv_s TYPE zamount.
lv_s = lv_l.`).length).to.equal(0);
  });
});
