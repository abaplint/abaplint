import {MemoryFile} from "../../../src/files/memory_file";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {Registry} from "../../../src/registry";
import {dtelRefXML, renameAll, tagValues, ttypXML} from "./_ddic_xml";

describe("Rename Global Class", () => {

  const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_FOO</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Description</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`;

  it("CLAS, simple example, just one abap file", () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS ZCL_FOO IMPLEMENTATION.
ENDCLASS.`;

    const reg = new Registry().addFiles([
      new MemoryFile("zcl_foo.clas.abap", abap),
      new MemoryFile("zcl_foo.clas.xml", xml),
    ]).parse();

    new Renamer(reg).rename("CLAS", "zcl_foo", "cl_foo");

    expect(reg.getObjectCount().normal).to.equal(1);
    for (const f of reg.getFiles()) {
      if (f.getFilename() === "cl_foo.clas.abap") {
        const expected = `CLASS cl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS cl_foo IMPLEMENTATION.
ENDCLASS.`;
        expect(f.getRaw()).to.equal(expected);
      } else if (f.getFilename() === "cl_foo.clas.xml") {
        expect(f.getRaw().includes("<CLSNAME>CL_FOO</CLSNAME>")).to.equal(true);
      } else {
        expect(1).to.equal(f.getFilename(), "unexpected file");
      }
    }
  });

  it("CLAS, with usage in PROG", () => {
    const clas = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS ZCL_FOO IMPLEMENTATION.
ENDCLASS.`;
    const prog = `DATA foo TYPE REF TO zcl_foo.`;

    const reg = new Registry().addFiles([
      new MemoryFile("zcl_foo.clas.abap", clas),
      new MemoryFile("zfoo.prog.abap", prog),
    ]).parse();

    new Renamer(reg).rename("CLAS", "zcl_foo", "cl_foo");

    expect(reg.getObjectCount().normal).to.equal(2);
    for (const f of reg.getFiles()) {
      if (f.getFilename() === "cl_foo.clas.abap") {
        const expected = `CLASS cl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS cl_foo IMPLEMENTATION.
ENDCLASS.`;
        expect(f.getRaw()).to.equal(expected);
      } else if (f.getFilename() === "zfoo.prog.abap") {
        expect(f.getRaw()).to.equal(`DATA foo TYPE REF TO cl_foo.`);
      } else {
        expect(1).to.equal(f.getFilename(), "unexpected file");
      }
    }
  });

  it("CLAS, with usage in IS INSTANCE OF and IS NOT INSTANCE OF", () => {
    const clas = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS ZCL_FOO IMPLEMENTATION.
ENDCLASS.`;
    const prog = `DATA obj TYPE REF TO object.
IF obj IS INSTANCE OF zcl_foo.
ENDIF.
IF obj IS NOT INSTANCE OF zcl_foo.
ENDIF.`;

    const reg = new Registry().addFiles([
      new MemoryFile("zcl_foo.clas.abap", clas),
      new MemoryFile("zfoo.prog.abap", prog),
    ]).parse();

    new Renamer(reg).rename("CLAS", "zcl_foo", "cl_foo");

    for (const f of reg.getFiles()) {
      if (f.getFilename() === "zfoo.prog.abap") {
        expect(f.getRaw()).to.equal(`DATA obj TYPE REF TO object.
IF obj IS INSTANCE OF cl_foo.
ENDIF.
IF obj IS NOT INSTANCE OF cl_foo.
ENDIF.`);
      }
    }
  });

  it("Two classes, static method call", () => {
    const clas1 = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS bar.
ENDCLASS.
CLASS ZCL_FOO IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const clas2 = `CLASS zcl_bar DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS bar.
ENDCLASS.
CLASS ZCL_bar IMPLEMENTATION.
  METHOD bar.
    zcl_foo=>bar( ).
  ENDMETHOD.
ENDCLASS.`;

    const reg = new Registry().addFiles([
      new MemoryFile("zcl_foo.clas.abap", clas1),
      new MemoryFile("zcl_bar.clas.abap", clas2),
    ]).parse();

    new Renamer(reg).rename("CLAS", "zcl_foo", "cl_foo");

    expect(reg.getObjectCount().normal).to.equal(2);
    for (const f of reg.getFiles()) {
      if (f.getFilename() === "cl_foo.clas.abap") {
        continue;
      } else if (f.getFilename() === "zcl_bar.clas.abap") {
        expect(f.getRaw()).to.include("cl_foo=>bar( ).");
      } else {
        expect(1).to.equal(f.getFilename(), "unexpected file");
      }
    }
  });

  it("CLAS, inferred type", () => {
    const clas = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS ZCL_FOO IMPLEMENTATION.
ENDCLASS.`;
    const prog = `DATA foo TYPE REF TO zcl_foo.
foo = NEW #( ).`;

    const reg = new Registry().addFiles([
      new MemoryFile("zcl_foo.clas.abap", clas),
      new MemoryFile("zfoo.prog.abap", prog),
    ]).parse();

    new Renamer(reg).rename("CLAS", "zcl_foo", "cl_foo");

    expect(reg.getObjectCount().normal).to.equal(2);
    for (const f of reg.getFiles()) {
      if (f.getFilename() === "cl_foo.clas.abap") {
        const expected = `CLASS cl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS cl_foo IMPLEMENTATION.
ENDCLASS.`;
        expect(f.getRaw()).to.equal(expected);
      } else if (f.getFilename() === "zfoo.prog.abap") {
        expect(f.getRaw()).to.equal(`DATA foo TYPE REF TO cl_foo.\nfoo = NEW #( ).`);
      } else {
        expect(1).to.equal(f.getFilename(), "unexpected file");
      }
    }
  });

  it("CLAS, with usage in TABL", () => {
    const clas = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS ZCL_FOO IMPLEMENTATION.
ENDCLASS.`;
    const tabl = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZEXCEL_S_DRAWINGS</TABNAME>
    <TABCLASS>INTTAB</TABCLASS>
    <EXCLASS>4</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>DRAWING</FIELDNAME>
     <ROLLNAME>ZCL_FOO</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <DATATYPE>REF</DATATYPE>
     <MASK>  REF RC</MASK>
     <COMPTYPE>R</COMPTYPE>
     <REFTYPE>C</REFTYPE>
    </DD03P>
    <DD03P>
     <FIELDNAME>DRAWING2</FIELDNAME>
     <ROLLNAME>ZCL_FOO</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <DATATYPE>REF</DATATYPE>
     <MASK>  REF RC</MASK>
     <COMPTYPE>R</COMPTYPE>
     <REFTYPE>C</REFTYPE>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const reg = new Registry().addFiles([
      new MemoryFile("zcl_foo.clas.abap", clas),
      new MemoryFile("zfoo.tabl.xml", tabl),
    ]).parse();

    new Renamer(reg).rename("CLAS", "zcl_foo", "cl_foo");

    expect(reg.getObjectCount().normal).to.equal(2);
    for (const f of reg.getFiles()) {
      if (f.getFilename() === "cl_foo.clas.abap") {
        const expected = `CLASS cl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS cl_foo IMPLEMENTATION.
ENDCLASS.`;
        expect(f.getRaw()).to.equal(expected);
      } else if (f.getFilename() === "zfoo.tabl.xml") {
        expect(f.getRaw()).to.include(`<ROLLNAME>CL_FOO</ROLLNAME>`);
      } else {
        expect(1).to.equal(f.getFilename(), "unexpected file");
      }
    }
  });

  it("CLAS, with usage in PROG, DEFAULT", () => {
    const clas = `CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    CONSTANTS const TYPE i VALUE 2.
ENDCLASS.
CLASS ZCL_FOO IMPLEMENTATION.
ENDCLASS.`;
    const prog = `DATA val TYPE i VALUE zcl_foo=>const.`;

    const reg = new Registry().addFiles([
      new MemoryFile("zcl_foo.clas.abap", clas),
      new MemoryFile("zfoo.prog.abap", prog),
    ]).parse();

    new Renamer(reg).rename("CLAS", "zcl_foo", "cl_foo");

    expect(reg.getObjectCount().normal).to.equal(2);
    for (const f of reg.getFiles()) {
      if (f.getFilename() === "cl_foo.clas.abap") {
        continue;
      } else if (f.getFilename() === "zfoo.prog.abap") {
        expect(f.getRaw()).to.equal(`DATA val TYPE i VALUE cl_foo=>const.`);
      } else {
        expect(1).to.equal(f.getFilename(), "unexpected file");
      }
    }
  });

  it("CLAS, row type of TTYP and REF TO in DTEL", () => {
    const clas = `CLASS cl_foo DEFINITION PUBLIC CREATE PUBLIC.
ENDCLASS.
CLASS cl_foo IMPLEMENTATION.
ENDCLASS.`;
    const result = renameAll([
      ["cl_foo.clas.abap", clas],
      ["tt_foo.ttyp.xml", ttypXML("tt_foo", "CL_FOO", "R")],
      ["ref_foo.dtel.xml", dtelRefXML("ref_foo", "CL_FOO", "C")],
    ], [["CLAS", "cl_foo", "zcl_foo"]]);
    expect(Object.keys(result).sort()).to.deep.equal(["ref_foo.dtel.xml", "tt_foo.ttyp.xml", "zcl_foo.clas.abap"]);
    expect(tagValues(result["tt_foo.ttyp.xml"], "ROWTYPE")).to.deep.equal(["ZCL_FOO"]);
    expect(tagValues(result["ref_foo.dtel.xml"], "DOMNAME")).to.deep.equal(["ZCL_FOO"]);
  });

});
