import {MemoryFile} from "../../../src/files/memory_file";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {Registry} from "../../../src/registry";
import {IRegistry} from "../../../src/_iregistry";

// a function group with a TOP include, a form include, one function module and a dynpro,
// and a report that calls the module and a form of the group
describe("Rename FUGR", () => {

  const prog = (name: string, subc: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>${name}</NAME>
    <SUBC>${subc}</SUBC>
    <FIXPT>X</FIXPT>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
  </asx:values>
 </asx:abap>
</abapGit>`;

  const group = (short: string, ns: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>foo functions</AREAT>
   <INCLUDES>
    <SOBJ_NAME>${ns}L${short}F01</SOBJ_NAME>
    <SOBJ_NAME>${ns}L${short}TOP</SOBJ_NAME>
    <SOBJ_NAME>${ns}SAPL${short}</SOBJ_NAME>
   </INCLUDES>
   <FUNCTIONS>
    <item>
     <FUNCNAME>Z_FOO_GET</FUNCNAME>
     <SHORT_TEXT>get</SHORT_TEXT>
     <EXPORT>
      <RSEXP>
       <PARAMETER>EV_VALUE</PARAMETER>
       <TYP>I</TYP>
      </RSEXP>
     </EXPORT>
    </item>
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;

  const dynpro = (short: string, ns: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>${ns}SAPL${short}</NAME>
    <SUBC>F</SUBC>
   </PROGDIR>
   <DYNPROS>
    <item>
     <HEADER>
      <PROGRAM>${ns}SAPL${short}</PROGRAM>
      <SCREEN>0100</SCREEN>
     </HEADER>
    </item>
   </DYNPROS>
  </asx:values>
 </asx:abap>
</abapGit>`;

  function build(ns: string, short: string): IRegistry {
    const lower = (ns + short).toLowerCase();
    const file = lower.replace(/\//g, "#");
    const nsFile = ns.toLowerCase().replace(/\//g, "#");
    const shortLower = short.toLowerCase();
    return new Registry().addFiles([
      new MemoryFile(`src/${file}.fugr.xml`, group(short, ns)),
      new MemoryFile(`src/${file}.fugr.${nsFile}sapl${shortLower}.abap`,
                     `INCLUDE ${lower.replace(shortLower, "l" + shortLower)}top.\nINCLUDE ${lower.replace(shortLower, "l" + shortLower)}uxx.\nINCLUDE ${lower.replace(shortLower, "l" + shortLower)}f01.`),
      new MemoryFile(`src/${file}.fugr.${nsFile}sapl${shortLower}.xml`, dynpro(short, ns)),
      new MemoryFile(`src/${file}.fugr.${nsFile}l${shortLower}top.abap`, `FUNCTION-POOL ${lower}.\nDATA gv_count TYPE i.`),
      new MemoryFile(`src/${file}.fugr.${nsFile}l${shortLower}top.xml`, prog(`${ns}L${short}TOP`, "I")),
      new MemoryFile(`src/${file}.fugr.${nsFile}l${shortLower}f01.abap`, `FORM count.\n  gv_count = gv_count + 1.\nENDFORM.`),
      new MemoryFile(`src/${file}.fugr.${nsFile}l${shortLower}f01.xml`, prog(`${ns}L${short}F01`, "I")),
      new MemoryFile(`src/${file}.fugr.z_foo_get.abap`, `FUNCTION z_foo_get.
*"----------------------------------------------------------------------
*"*"Local Interface:
*"  EXPORTING
*"     REFERENCE(EV_VALUE) TYPE  I
*"----------------------------------------------------------------------
  PERFORM count.
  ev_value = gv_count.
ENDFUNCTION.`),
      new MemoryFile("src/zfoo_report.prog.xml", prog("ZFOO_REPORT", "1")),
      new MemoryFile("src/zfoo_report.prog.abap", `REPORT zfoo_report.
DATA lv_value TYPE i.
CALL FUNCTION 'Z_FOO_GET'
  IMPORTING
    ev_value = lv_value.
PERFORM count IN PROGRAM ${lower.replace(shortLower, "sapl" + shortLower)}.
PERFORM count IN PROGRAM ${lower.replace(shortLower, "sapl" + shortLower)}x IF FOUND.
WRITE lv_value.`),
    ]).parse();
  }

  function raw(reg: IRegistry, filename: string): string {
    const file = reg.getFileByName(filename);
    expect(file, filename).to.not.equal(undefined);
    return file!.getRaw();
  }

  it("the group, its programs and includes, and the PERFORM IN PROGRAM of a report", () => {
    const reg = build("", "ZFOO");
    new Renamer(reg).rename("FUGR", "zfoo", "zbar");

    expect(reg.getObjectCount().normal).to.equal(2);
    expect(Array.from(reg.getFiles()).map(f => f.getFilename()).sort()).to.deep.equal([
      "src/zbar.fugr.lzbarf01.abap",
      "src/zbar.fugr.lzbarf01.xml",
      "src/zbar.fugr.lzbartop.abap",
      "src/zbar.fugr.lzbartop.xml",
      "src/zbar.fugr.saplzbar.abap",
      "src/zbar.fugr.saplzbar.xml",
      "src/zbar.fugr.xml",
      "src/zbar.fugr.z_foo_get.abap",
      "src/zfoo_report.prog.abap",
      "src/zfoo_report.prog.xml",
    ]);

    const xml = raw(reg, "src/zbar.fugr.xml");
    expect(xml).to.include("<SOBJ_NAME>LZBARF01</SOBJ_NAME>");
    expect(xml).to.include("<SOBJ_NAME>LZBARTOP</SOBJ_NAME>");
    expect(xml).to.include("<SOBJ_NAME>SAPLZBAR</SOBJ_NAME>");
    // the function module and the description keep their names
    expect(xml).to.include("<FUNCNAME>Z_FOO_GET</FUNCNAME>");
    expect(xml).to.include("<AREAT>foo functions</AREAT>");

    expect(raw(reg, "src/zbar.fugr.saplzbar.abap")).to.equal("INCLUDE lzbartop.\nINCLUDE lzbaruxx.\nINCLUDE lzbarf01.");
    const main = raw(reg, "src/zbar.fugr.saplzbar.xml");
    expect(main).to.include("<NAME>SAPLZBAR</NAME>");
    expect(main).to.include("<PROGRAM>SAPLZBAR</PROGRAM>");
    expect(raw(reg, "src/zbar.fugr.lzbartop.abap")).to.equal("FUNCTION-POOL zbar.\nDATA gv_count TYPE i.");
    expect(raw(reg, "src/zbar.fugr.lzbartop.xml")).to.include("<NAME>LZBARTOP</NAME>");
    expect(raw(reg, "src/zbar.fugr.lzbarf01.xml")).to.include("<NAME>LZBARF01</NAME>");
    expect(raw(reg, "src/zbar.fugr.z_foo_get.abap")).to.include("FUNCTION z_foo_get.");

    const report = raw(reg, "src/zfoo_report.prog.abap");
    expect(report).to.include("PERFORM count IN PROGRAM saplzbar.");
    // another program whose name starts the same
    expect(report).to.include("PERFORM count IN PROGRAM saplzfoox IF FOUND.");
    expect(report).to.include("CALL FUNCTION 'Z_FOO_GET'");
  });

  it("the group keeps no issue", () => {
    const reg = build("", "ZFOO");
    new Renamer(reg).rename("FUGR", "zfoo", "zbar");

    expect(reg.getObject("FUGR", "ZBAR")).to.not.equal(undefined);
    const issues = reg.findIssues().filter(i => i.getKey() === "parser_error" || i.getKey() === "check_syntax"
      || i.getKey() === "check_include");
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("a namespaced group into another namespace", () => {
    const reg = build("/FOO/", "GRP");
    new Renamer(reg).rename("FUGR", "/foo/grp", "/bar/grp2");

    expect(reg.getObject("FUGR", "/BAR/GRP2")).to.not.equal(undefined);
    const xml = raw(reg, "src/#bar#grp2.fugr.xml");
    expect(xml).to.include("<SOBJ_NAME>/BAR/LGRP2TOP</SOBJ_NAME>");
    expect(xml).to.include("<SOBJ_NAME>/BAR/SAPLGRP2</SOBJ_NAME>");
    expect(raw(reg, "src/#bar#grp2.fugr.#bar#saplgrp2.abap")).to.include("INCLUDE /bar/lgrp2top.");
    expect(raw(reg, "src/#bar#grp2.fugr.#bar#lgrp2top.abap")).to.include("FUNCTION-POOL /bar/grp2.");
    expect(raw(reg, "src/#bar#grp2.fugr.#bar#lgrp2top.xml")).to.include("<NAME>/BAR/LGRP2TOP</NAME>");
    expect(raw(reg, "src/zfoo_report.prog.abap")).to.include("PERFORM count IN PROGRAM /bar/saplgrp2.");
    expect(raw(reg, "src/#bar#grp2.fugr.z_foo_get.abap")).to.include("FUNCTION z_foo_get.");
  });

});
