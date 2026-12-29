import {expect} from "chai";
import {dtelField, dtelXML, renameAll, tablXML, ttypXML} from "./_ddic_xml";

// the types in the interface of a function module follow a renamed structure, data element or table type:
// TYP, DBFIELD and DBSTRUCT in the .fugr.xml and the *" interface comment of the module
describe("Rename, the types of a function module interface", () => {

  const group = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>foo functions</AREAT>
   <INCLUDES>
    <SOBJ_NAME>LZFOOTOP</SOBJ_NAME>
    <SOBJ_NAME>SAPLZFOO</SOBJ_NAME>
   </INCLUDES>
   <FUNCTIONS>
    <item>
     <FUNCNAME>Z_FOO_RUN</FUNCNAME>
     <SHORT_TEXT>run</SHORT_TEXT>
     <IMPORT>
      <RSIMP>
       <PARAMETER>IS_REQ</PARAMETER>
       <TYP>ZFOO_S_REQ</TYP>
      </RSIMP>
      <RSIMP>
       <PARAMETER>IV_ID</PARAMETER>
       <TYP>ZFOO_ID</TYP>
      </RSIMP>
      <RSIMP>
       <PARAMETER>IS_OTHER</PARAMETER>
       <TYP>ZFOO_S_REQUEST</TYP>
      </RSIMP>
     </IMPORT>
     <CHANGING>
      <RSCHA>
       <PARAMETER>CV_ID</PARAMETER>
       <DBFIELD>ZFOO_S_REQ-ID</DBFIELD>
      </RSCHA>
     </CHANGING>
     <EXPORT>
      <RSEXP>
       <PARAMETER>ET_LIST</PARAMETER>
       <TYP>ZFOO_T_REQ</TYP>
      </RSEXP>
     </EXPORT>
     <TABLES>
      <RSTBL>
       <PARAMETER>IT_REQ</PARAMETER>
       <DBSTRUCT>ZFOO_S_REQ</DBSTRUCT>
      </RSTBL>
     </TABLES>
    </item>
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;

  const module = `FUNCTION z_foo_run.
*"----------------------------------------------------------------------
*"*"Local Interface:
*"  IMPORTING
*"     VALUE(IS_REQ) TYPE  ZFOO_S_REQ
*"     VALUE(IV_ID) TYPE  ZFOO_ID
*"     VALUE(IS_OTHER) TYPE  ZFOO_S_REQUEST
*"  EXPORTING
*"     VALUE(ET_LIST) TYPE  ZFOO_T_REQ
*"  TABLES
*"      IT_REQ STRUCTURE  ZFOO_S_REQ
*"  CHANGING
*"     VALUE(CV_ID) LIKE  ZFOO_S_REQ-ID
*"----------------------------------------------------------------------
  CLEAR et_list.
ENDFUNCTION.`;

  const files: [string, string][] = [
    ["src/zfoo_id.dtel.xml", dtelXML("zfoo_id")],
    ["src/zfoo_s_req.tabl.xml", tablXML("zfoo_s_req", [dtelField("ID", "ZFOO_ID")])],
    ["src/zfoo_s_request.tabl.xml", tablXML("zfoo_s_request", [dtelField("ID", "ZFOO_ID")])],
    ["src/zfoo_t_req.ttyp.xml", ttypXML("zfoo_t_req", "ZFOO_S_REQ", "S")],
    ["src/zfoo.fugr.xml", group],
    ["src/zfoo.fugr.saplzfoo.abap", "INCLUDE lzfootop.\nINCLUDE lzfoouxx."],
    ["src/zfoo.fugr.lzfootop.abap", "FUNCTION-POOL zfoo."],
    ["src/zfoo.fugr.z_foo_run.abap", module],
  ];

  it("a structure: TYP, DBFIELD and DBSTRUCT, and the interface comment", () => {
    const result = renameAll(files, [["TABL", "zfoo_s_req", "zbar_s_req"]]);
    const xml = result["src/zfoo.fugr.xml"];
    expect(xml).to.include("<TYP>ZBAR_S_REQ</TYP>");
    expect(xml).to.include("<DBFIELD>ZBAR_S_REQ-ID</DBFIELD>");
    expect(xml).to.include("<DBSTRUCT>ZBAR_S_REQ</DBSTRUCT>");
    expect(xml).to.not.include("ZFOO_S_REQ<");
    expect(xml).to.not.include("ZFOO_S_REQ-");
    // a name the old one only starts
    expect(xml).to.include("<TYP>ZFOO_S_REQUEST</TYP>");

    const abap = result["src/zfoo.fugr.z_foo_run.abap"];
    expect(abap).to.include("*\"     VALUE(IS_REQ) TYPE  ZBAR_S_REQ\n");
    expect(abap).to.include("*\"      IT_REQ STRUCTURE  ZBAR_S_REQ\n");
    expect(abap).to.include("*\"     VALUE(CV_ID) LIKE  ZBAR_S_REQ-ID\n");
    expect(abap).to.include("*\"     VALUE(IS_OTHER) TYPE  ZFOO_S_REQUEST\n");
  });

  it("a data element", () => {
    const result = renameAll(files, [["DTEL", "zfoo_id", "zbar_id"]]);
    expect(result["src/zfoo.fugr.xml"]).to.include("<TYP>ZBAR_ID</TYP>");
    expect(result["src/zfoo.fugr.z_foo_run.abap"]).to.include("*\"     VALUE(IV_ID) TYPE  ZBAR_ID\n");
  });

  it("a table type", () => {
    const result = renameAll(files, [["TTYP", "zfoo_t_req", "zbar_t_req"]]);
    expect(result["src/zfoo.fugr.xml"]).to.include("<TYP>ZBAR_T_REQ</TYP>");
    expect(result["src/zfoo.fugr.z_foo_run.abap"]).to.include("*\"     VALUE(ET_LIST) TYPE  ZBAR_T_REQ\n");
  });

});
