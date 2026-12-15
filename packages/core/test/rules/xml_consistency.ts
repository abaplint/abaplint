import {Registry} from "../../src/registry";
import {XMLConsistency, XMLConsistencyConf} from "../../src/rules";
import {expect} from "chai";
import {IRegistry} from "../../src/_iregistry";
import {Issue} from "../../src/issue";
import {MemoryFile} from "../../src/files/memory_file";
import {Severity} from "../../src/severity";

async function run(reg: IRegistry, conf?: XMLConsistencyConf): Promise<Issue[]> {
  await reg.parseAsync();
  const rule = new XMLConsistency();
  if (conf) {
    rule.setConfig(conf);
  }
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_KLAUS</CLSNAME>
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

describe("rule, xml_consistency, error", async () => {

  it("test, name mismatch", async () => {
    const reg = new Registry().addFile(new MemoryFile("zcl_lars.clas.xml", xml));
    const issues = await run(reg);
    expect(issues.length).to.equals(1);
  });

});

describe("rule, xml_consistency, okay", () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
  <abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
   <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
    <asx:values>
     <VSEOCLASS>
      <CLSNAME>ZCL_LARS</CLSNAME>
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

  const abap = `
    CLASS ZCL_LARS DEFINITION PUBLIC CREATE PUBLIC .
    ENDCLASS.
    CLASS ZCL_LARS IMPLEMENTATION.
    ENDCLASS.`;

  it("test", async () => {
    const reg = new Registry().addFile(new MemoryFile("zcl_lars.clas.xml", xml)).addFile(new MemoryFile("zcl_lars.clas.abap", abap));
    const issues = await run(reg);
    expect(issues.length).to.equals(0);
  });
});

describe("rule, xml_consistency, mismatch xml and abap", () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
  <abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
   <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
    <asx:values>
     <VSEOCLASS>
      <CLSNAME>ZCL_LARS</CLSNAME>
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

  const abap = `
    CLASS cl_lars DEFINITION PUBLIC CREATE PUBLIC .
    ENDCLASS.
    CLASS cl_lars IMPLEMENTATION.
    ENDCLASS.`;

  it("test", async () => {
    const reg = new Registry().addFile(new MemoryFile("zcl_lars.clas.xml", xml)).addFile(new MemoryFile("zcl_lars.clas.abap", abap));
    const issues = await run(reg);
    expect(issues.length).to.equals(1);
  });
});

describe("description too long", () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
  <abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
   <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
    <asx:values>
     <VSEOCLASS>
      <CLSNAME>ZCL_LARS</CLSNAME>
      <LANGU>E</LANGU>
      <DESCRIPT>abapGit - ENHO - Enhancement Implementation of Function Groups</DESCRIPT>
      <STATE>1</STATE>
      <CLSCCINCL>X</CLSCCINCL>
      <FIXPT>X</FIXPT>
      <UNICODE>X</UNICODE>
     </VSEOCLASS>
    </asx:values>
   </asx:abap>
  </abapGit>`;

  const abap = `
    CLASS zcl_lars DEFINITION PUBLIC CREATE PUBLIC .
    ENDCLASS.
    CLASS zcl_lars IMPLEMENTATION.
    ENDCLASS.`;

  it("test", async () => {
    const reg = new Registry().addFile(new MemoryFile("zcl_lars.clas.xml", xml)).addFile(new MemoryFile("zcl_lars.clas.abap", abap));
    const issues = await run(reg);
    expect(issues.length).to.equals(1);
  });
});

describe("rule, xml_consistency, INTF mismatch xml and abap", () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_INTF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOINTERF>
    <CLSNAME>ZIF_ABAPGIT_XML_INPUT</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Interface for XML INPUT</DESCRIPT>
    <EXPOSURE>2</EXPOSURE>
    <STATE>1</STATE>
    <UNICODE>X</UNICODE>
   </VSEOINTERF>
  </asx:values>
 </asx:abap>
</abapGit>`;

  it("test", async () => {
    const abap = `
INTERFACE if_abapgit_xml_input PUBLIC.
ENDINTERFACE.`;

    const reg = new Registry().addFile(new MemoryFile("zif_abapgit_xml_input.intf.xml", xml)).addFile(new MemoryFile("zif_abapgit_xml_input.intf.abap", abap));
    const issues = await run(reg);
    expect(issues.length).to.equals(1);
  });

  it("parsing/syntax error should not trigger xml consistency", async () => {
    const abap = `
INTERFACE if_abapgit_xml_input PUBLIC.
  INTERFACES zif_not_found.
ENDINTERFACE.`;

    const reg = new Registry().addFile(
      new MemoryFile("zif_abapgit_xml_input.intf.xml", xml)).addFile(
      new MemoryFile("#foo#zif.intf.abap", abap));
    const issues = await run(reg);
    expect(issues.length).to.equals(0);
  });
});

describe("rule, xml_consistency, INTF ok, with namespace", () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_INTF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOINTERF>
    <CLSNAME>/FOO/ZIF</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Interface for XML INPUT</DESCRIPT>
    <EXPOSURE>2</EXPOSURE>
    <STATE>1</STATE>
    <UNICODE>X</UNICODE>
   </VSEOINTERF>
  </asx:values>
 </asx:abap>
</abapGit>`;

  it("test", async () => {
    const abap = `
    INTERFACE /foo/zif PUBLIC.
    ENDINTERFACE.`;

    const reg = new Registry().addFile(new MemoryFile("#foo#zif.intf.xml", xml)).addFile(new MemoryFile("#foo#zif.intf.abap", abap));
    const issues = await run(reg);
    expect(issues.length).to.equals(0);
  });
});

describe("xml consistency", () => {
  it("parser error", async () => {
    const reg = new Registry().addFile(new MemoryFile("zcl_lars.msag.xml", `parser error`));
    const issues = await run(reg);
    expect(issues.length).to.equals(1);
  });

  it("unexpected abapGit version", async () => {
    const reg = new Registry().addFile(new MemoryFile("zcl_lars.clas.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_LARS</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Description</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`)).addFile(new MemoryFile("zcl_lars.clas.abap", `
CLASS zcl_lars DEFINITION PUBLIC CREATE PUBLIC.
ENDCLASS.
CLASS zcl_lars IMPLEMENTATION.
ENDCLASS.`));
    const issues = await run(reg);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("Unexpected abapGit version");
  });

  it("unexpected abapGit serializer_version", async () => {
    const reg = new Registry().addFile(new MemoryFile("zcl_lars.clas.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_LARS</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Description</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`)).addFile(new MemoryFile("zcl_lars.clas.abap", `
CLASS zcl_lars DEFINITION PUBLIC CREATE PUBLIC.
ENDCLASS.
CLASS zcl_lars IMPLEMENTATION.
ENDCLASS.`));
    const issues = await run(reg);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("Unexpected abapGit serializer_version");
  });

  it("parser error, DTEL", async () => {
    const reg = new Registry().addFile(new MemoryFile("zdtel.dtel.xml", `parser error`));
    const issues = await run(reg);
    expect(issues.length).to.equals(1);
  });

  it("parser error, xml ok, abap not", async () => {
    const reg = new Registry().addFile(new MemoryFile("zcl_klaus.clas.xml", xml)).addFile(new MemoryFile("zcl_klaus.clas.abap", "parser error"));
    const issues = await run(reg);
    expect(issues.length).to.equals(0);
  });

  it("not ok ampersand", async () => {
    const reg = new Registry().addFile(new MemoryFile("package.devc.xml", "<foo>sdfsd & sfds</foo>"));
    const issues = await run(reg);
    expect(issues.length).to.equals(1);
  });
});

async function runTabl(fields: string): Promise<Issue[]> {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTABL</TABNAME>
    <TABCLASS>INTTAB</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
    ${fields}
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
  const reg = new Registry().addFile(new MemoryFile("ztabl.tabl.xml", xml));
  return run(reg);
}

describe("rule, xml_consistency, TABL QUAN reference fields", () => {
  it("errors when reference fields are not set", async () => {
    const issues = await runTabl(`<DD03P>
     <FIELDNAME>QUANTITY</FIELDNAME>
     <DATATYPE>QUAN</DATATYPE>
     <LENG>000013</LENG>
     <DECIMALS>000003</DECIMALS>
    </DD03P>`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("QUAN field QUANTITY must have REFTABLE and REFFIELD set");
  });

  it("allows QUAN fields with reference fields set", async () => {
    const issues = await runTabl(`<DD03P>
     <FIELDNAME>QUANTITY</FIELDNAME>
     <DATATYPE>QUAN</DATATYPE>
     <LENG>000013</LENG>
     <DECIMALS>000003</DECIMALS>
     <REFTABLE>ZTABL</REFTABLE>
     <REFFIELD>UNIT</REFFIELD>
    </DD03P>`);
    expect(issues.length).to.equal(0);
  });
});

async function runTablXml(xml: string): Promise<Issue[]> {
  const reg = new Registry().addFile(new MemoryFile("ztabl.tabl.xml", xml));
  return run(reg);
}

function transparentTabl(dd02v: string, dd09l: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTABL</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>Description</DDTEXT>
${dd02v}
   </DD02V>
   <DD09L>
    <TABNAME>ZTABL</TABNAME>
    <AS4LOCAL>A</AS4LOCAL>
${dd09l}
    <BUFALLOW>N</BUFALLOW>
   </DD09L>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>FIELD</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
}

describe("rule, xml_consistency, TABL delivery class and size category", () => {

  it("no issues when both are set", async () => {
    const issues = await runTablXml(transparentTabl(`    <CONTFLAG>A</CONTFLAG>`, `    <TABKAT>0</TABKAT>\n    <TABART>APPL0</TABART>`));
    expect(issues.length).to.equal(0);
  });

  it("errors when delivery class is missing", async () => {
    const issues = await runTablXml(transparentTabl(``, `    <TABKAT>0</TABKAT>\n    <TABART>APPL0</TABART>`));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Transparent table must have delivery class(CONTFLAG in DD02V) set");
  });

  it("errors when size category is missing", async () => {
    const issues = await runTablXml(transparentTabl(`    <CONTFLAG>A</CONTFLAG>`, `    <TABART>APPL0</TABART>`));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Transparent table must have size category(TABKAT in DD09L) set");
  });

  it("errors when delivery class is empty", async () => {
    const issues = await runTablXml(transparentTabl(`    <CONTFLAG/>`, `    <TABKAT>0</TABKAT>`));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("delivery class");
  });

  it("errors when size category is empty", async () => {
    const issues = await runTablXml(transparentTabl(`    <CONTFLAG>A</CONTFLAG>`, `    <TABKAT/>`));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("size category");
  });

  it("errors when both are missing", async () => {
    const issues = await runTablXml(transparentTabl(``, ``));
    expect(issues.length).to.equal(2);
  });

  it("no issues for structures", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTABL</TABNAME>
    <TABCLASS>INTTAB</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>FIELD</FIELDNAME>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runTablXml(xml);
    expect(issues.length).to.equal(0);
  });

});

describe("rule, xml_consistency, reserved transparent table field names", () => {
  for (const name of ["ZONE", "Handler", "section", "PARAMETER", "DAY", "hour"]) {
    it(`reports reserved field ${name}`, async () => {
      const xml = transparentTabl("    <CONTFLAG>A</CONTFLAG>", "    <TABKAT>0</TABKAT>")
        .replace("<FIELDNAME>FIELD</FIELDNAME>", `<FIELDNAME>${name}</FIELDNAME>`);
      const issues = await runTablXml(xml);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.equal(`Table field name "${name}" is reserved`);
    });
  }

  it("reports reserved fields using a data element", async () => {
    const xml = transparentTabl("    <CONTFLAG>A</CONTFLAG>", "    <TABKAT>0</TABKAT>")
      .replace(/<DD03P>[\s\S]*?<\/DD03P>/, `<DD03P>
     <FIELDNAME>ZONE</FIELDNAME>
     <ROLLNAME>CHAR80</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>`);
    const issues = await runTablXml(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal('Table field name "ZONE" is reserved');
  });

  for (const name of ["TEXT", "LENGTH", "ZONE_ID", "HANDLER_ID", "SECTION_ID", "PARAMETER_ID", "UTC_DAY", "UTC_HOUR"]) {
    it(`allows ordinary field ${name}`, async () => {
      const xml = transparentTabl("    <CONTFLAG>A</CONTFLAG>", "    <TABKAT>0</TABKAT>")
        .replace("<FIELDNAME>FIELD</FIELDNAME>", `<FIELDNAME>${name}</FIELDNAME>`);
      expect((await runTablXml(xml)).length).to.equal(0);
    });
  }

  it("does not apply database field restrictions to structures", async () => {
    const issues = await runTabl(`<DD03P>
     <FIELDNAME>ZONE</FIELDNAME>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>`);
    expect(issues.length).to.equal(0);
  });
});

describe("rule, xml_consistency, TABL INTTYPE", () => {
  function field(datatype: string, inttype: string): string {
    return `<DD03P>
     <FIELDNAME>FIELD</FIELDNAME>
     <INTTYPE>${inttype}</INTTYPE>
     <INTLEN>000004</INTLEN>
     <DATATYPE>${datatype}</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>`;
  }

  it("reports INT4 with INTTYPE I", async () => {
    const issues = await runTabl(field("INT4", "I"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`Field FIELD: INTTYPE "I" does not match DATATYPE INT4, abapGit serializes "X"`);
  });

  it("reports in transparent tables too", async () => {
    const xml = transparentTabl("    <CONTFLAG>A</CONTFLAG>", "    <TABKAT>0</TABKAT>")
      .replace(/<DD03P>[\s\S]*?<\/DD03P>/, field("INT4", "I"));
    expect((await runTablXml(xml)).length).to.equal(1);
  });

  for (const [datatype, inttype] of [["INT4", "X"], ["CHAR", "C"], ["DEC", "P"], ["STRG", "g"], ["DATS", "D"], ["TIMS", "T"], ["RAW", "X"]]) {
    it(`allows ${datatype} with INTTYPE ${inttype}`, async () => {
      expect((await runTabl(field(datatype, inttype))).length).to.equal(0);
    });
  }

  it("reports STRG with INTTYPE C", async () => {
    expect((await runTabl(field("STRG", "C"))).length).to.equal(1);
  });

  it("does not check a DATATYPE without a confirmed pair", async () => {
    expect((await runTabl(field("NUMC", "C"))).length).to.equal(0);
    expect((await runTabl(field("INT2", "I"))).length).to.equal(0);
  });

  it("does not check a field without INTTYPE", async () => {
    expect((await runTabl(`<DD03P>
     <FIELDNAME>FIELD</FIELDNAME>
     <DATATYPE>INT4</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>`)).length).to.equal(0);
  });
});

async function runDtel(xml: string, conf?: XMLConsistencyConf): Promise<Issue[]> {
  const reg = new Registry().addFile(new MemoryFile("zdtel.dtel.xml", xml));
  return run(reg, conf);
}

describe("rule, xml_consistency, DTEL label lengths", () => {

  it("no issues when all texts are within limits", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DTELMASTER>E</DTELMASTER>
    <HEADLEN>10</HEADLEN>
    <SCRLEN1>05</SCRLEN1>
    <SCRLEN2>10</SCRLEN2>
    <SCRLEN3>20</SCRLEN3>
    <DDTEXT>Short description</DDTEXT>
    <REPTEXT>Heading</REPTEXT>
    <SCRTEXT_S>Short</SCRTEXT_S>
    <SCRTEXT_M>Medium txt</SCRTEXT_M>
    <SCRTEXT_L>Long label text here</SCRTEXT_L>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDtel(xml);
    expect(issues.length).to.equal(0);
  });

  it("DDTEXT exceeds 60 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DDTEXT>This description is way too long and definitely exceeds sixty characters total</DDTEXT>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDtel(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("DDTEXT");
  });

  it("DDTEXT exactly 60 characters is ok", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DDTEXT>123456789012345678901234567890123456789012345678901234567890</DDTEXT>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDtel(xml);
    expect(issues.length).to.equal(0);
  });

  it("SCRTEXT_S exceeds SCRLEN1", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DTELMASTER>E</DTELMASTER>
    <SCRLEN1>05</SCRLEN1>
    <SCRTEXT_S>TooLong</SCRTEXT_S>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDtel(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("SCRTEXT_S");
  });

  it("defaults and uses separate severity for text and translation length checks", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DDTEXT>This description is way too long and definitely exceeds sixty characters total</DDTEXT>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const conf = new XMLConsistencyConf();
    conf.severity = Severity.Info;
    let issues = await runDtel(xml, conf);
    expect(issues.length).to.equal(1);
    expect(issues[0].getSeverity()).to.equal(Severity.Error);

    conf.textAndTranslationLengthSeverity = Severity.Warning;
    issues = await runDtel(xml, conf);
    expect(issues.length).to.equal(1);
    expect(issues[0].getSeverity()).to.equal(Severity.Warning);
  });

  it("dataElementSeverity is independent of textAndTranslationLengthSeverity", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DDTEXT>This description is way too long and definitely exceeds sixty characters total</DDTEXT>
    <SCRLEN1>05</SCRLEN1>
    <SCRTEXT_S>TooLong</SCRTEXT_S>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const conf = new XMLConsistencyConf();
    conf.severity = Severity.Error;

    // DTELMASTER is missing, plus DDTEXT and SCRTEXT_S are too long
    let issues = await runDtel(xml, conf);
    expect(issues.length).to.equal(3);
    expect(issues[0].getMessage()).to.include("DTELMASTER");
    expect(issues.map(i => i.getSeverity())).to.deep.equal([Severity.Error, Severity.Error, Severity.Error]);

    conf.dataElementSeverity = Severity.Info;
    conf.textAndTranslationLengthSeverity = Severity.Warning;
    issues = await runDtel(xml, conf);
    expect(issues.length).to.equal(3);
    expect(issues.map(i => i.getSeverity())).to.deep.equal([Severity.Info, Severity.Warning, Severity.Warning]);
  });

  it("SCRTEXT_M exceeds SCRLEN2", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DTELMASTER>E</DTELMASTER>
    <SCRLEN2>10</SCRLEN2>
    <SCRTEXT_M>Medium text too long</SCRTEXT_M>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDtel(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("SCRTEXT_M");
  });

  it("SCRTEXT_L exceeds SCRLEN3", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DTELMASTER>E</DTELMASTER>
    <SCRLEN3>10</SCRLEN3>
    <SCRTEXT_L>Long label text exceeding limit</SCRTEXT_L>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDtel(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("SCRTEXT_L");
  });

  it("REPTEXT exceeds HEADLEN", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DTELMASTER>E</DTELMASTER>
    <HEADLEN>05</HEADLEN>
    <REPTEXT>Heading too long</REPTEXT>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDtel(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("REPTEXT");
  });

  it("multiple violations reported", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DTELMASTER>E</DTELMASTER>
    <HEADLEN>03</HEADLEN>
    <SCRLEN1>03</SCRLEN1>
    <REPTEXT>Heading too long</REPTEXT>
    <SCRTEXT_S>Short text too long</SCRTEXT_S>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDtel(xml);
    expect(issues.length).to.equal(2);
  });

  it("reports missing length fields for present labels", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <SCRTEXT_S>Short</SCRTEXT_S>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDtel(xml);
    expect(issues.length).to.equal(2);
    expect(issues[0].getMessage()).to.include("SCRLEN1");
    expect(issues[1].getMessage()).to.include("DTELMASTER");
  });

  it("reports all missing label length fields", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <SCRTEXT_S>Short</SCRTEXT_S>
    <SCRTEXT_M>Medium</SCRTEXT_M>
    <SCRTEXT_L>Long</SCRTEXT_L>
    <REPTEXT>Heading</REPTEXT>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000010</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDtel(xml);
    expect(issues.length).to.equal(5);
    expect(issues.map((i) => i.getMessage()).join(" ")).to.include("SCRLEN1");
    expect(issues.map((i) => i.getMessage()).join(" ")).to.include("SCRLEN2");
    expect(issues.map((i) => i.getMessage()).join(" ")).to.include("SCRLEN3");
    expect(issues.map((i) => i.getMessage()).join(" ")).to.include("HEADLEN");
    expect(issues.map((i) => i.getMessage()).join(" ")).to.include("DTELMASTER");
  });


  describe("Translation label lengths", () => {

    it("translation SCRTEXT_M exceeds SCRLEN2", async () => {
      const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DTELMASTER>E</DTELMASTER>
    <SCRLEN1>10</SCRLEN1>
    <SCRLEN2>10</SCRLEN2>
    <SCRLEN3>40</SCRLEN3>
    <HEADLEN>55</HEADLEN>
    <DDTEXT>Text</DDTEXT>
    <SCRTEXT_S>Short</SCRTEXT_S>
    <SCRTEXT_M>Medium</SCRTEXT_M>
    <SCRTEXT_L>Long</SCRTEXT_L>
   </DD04V>
   <DD04_TEXTS>
    <item>
     <DDLANGUAGE>F</DDLANGUAGE>
     <DDTEXT>Text</DDTEXT>
     <SCRTEXT_S>Short</SCRTEXT_S>
     <SCRTEXT_M>medium text too long</SCRTEXT_M>
     <SCRTEXT_L>Long</SCRTEXT_L>
    </item>
   </DD04_TEXTS>
  </asx:values>
 </asx:abap>
</abapGit>`;
      const issues = await runDtel(xml);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.include("[F]");
      expect(issues[0].getMessage()).to.include("SCRTEXT_M");
    });

    it("translation SCRTEXT_S exceeds SCRLEN1", async () => {
      const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DTELMASTER>E</DTELMASTER>
    <SCRLEN1>05</SCRLEN1>
    <SCRLEN2>20</SCRLEN2>
    <SCRLEN3>40</SCRLEN3>
    <HEADLEN>55</HEADLEN>
    <DDTEXT>Text</DDTEXT>
    <SCRTEXT_S>Short</SCRTEXT_S>
    <SCRTEXT_M>Medium</SCRTEXT_M>
    <SCRTEXT_L>Long</SCRTEXT_L>
   </DD04V>
   <DD04_TEXTS>
    <item>
     <DDLANGUAGE>I</DDLANGUAGE>
     <DDTEXT>Text</DDTEXT>
     <SCRTEXT_S>toolong</SCRTEXT_S>
     <SCRTEXT_M>Medium</SCRTEXT_M>
     <SCRTEXT_L>Long</SCRTEXT_L>
    </item>
   </DD04_TEXTS>
  </asx:values>
 </asx:abap>
</abapGit>`;
      const issues = await runDtel(xml);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.include("[I]");
      expect(issues[0].getMessage()).to.include("SCRTEXT_S");
    });

    it("multiple translations, multiple violations", async () => {
      const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DTELMASTER>E</DTELMASTER>
    <SCRLEN1>05</SCRLEN1>
    <SCRLEN2>10</SCRLEN2>
    <SCRLEN3>40</SCRLEN3>
    <HEADLEN>55</HEADLEN>
    <DDTEXT>Text</DDTEXT>
   </DD04V>
   <DD04_TEXTS>
    <item>
     <DDLANGUAGE>F</DDLANGUAGE>
     <SCRTEXT_M>medium text too long</SCRTEXT_M>
    </item>
    <item>
     <DDLANGUAGE>I</DDLANGUAGE>
     <SCRTEXT_S>toolong</SCRTEXT_S>
    </item>
   </DD04_TEXTS>
  </asx:values>
 </asx:abap>
</abapGit>`;
      const issues = await runDtel(xml);
      expect(issues.length).to.equal(2);
    });

    it("translations within limits have no issues", async () => {
      const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DTELMASTER>E</DTELMASTER>
    <SCRLEN1>10</SCRLEN1>
    <SCRLEN2>20</SCRLEN2>
    <SCRLEN3>40</SCRLEN3>
    <HEADLEN>55</HEADLEN>
    <DDTEXT>Text</DDTEXT>
   </DD04V>
   <DD04_TEXTS>
    <item>
     <DDLANGUAGE>D</DDLANGUAGE>
     <SCRTEXT_S>Short val</SCRTEXT_S>
     <SCRTEXT_M>Medium text value</SCRTEXT_M>
     <SCRTEXT_L>Long label text value</SCRTEXT_L>
    </item>
   </DD04_TEXTS>
  </asx:values>
 </asx:abap>
</abapGit>`;
      const issues = await runDtel(xml);
      expect(issues.length).to.equal(0);
    });

  });


});

async function runTran(xml: string): Promise<Issue[]> {
  const reg = new Registry().addFile(new MemoryFile("ztran.tran.xml", xml));
  return run(reg);
}

describe("rule, xml_consistency, TRAN description length", () => {

  it("no issue when description is within 36 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TRAN" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <TSTC>
    <TCODE>ZTRAN</TCODE>
    <PGMNA>ZTRAN</PGMNA>
   </TSTC>
   <TSTCT>
    <SPRSL>E</SPRSL>
    <TCODE>ZTRAN</TCODE>
    <TTEXT>Short description</TTEXT>
   </TSTCT>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runTran(xml);
    expect(issues.length).to.equal(0);
  });

  it("description exactly 36 characters is ok", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TRAN" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <TSTC>
    <TCODE>ZTRAN</TCODE>
    <PGMNA>ZTRAN</PGMNA>
   </TSTC>
   <TSTCT>
    <SPRSL>E</SPRSL>
    <TCODE>ZTRAN</TCODE>
    <TTEXT>123456789012345678901234567890123456</TTEXT>
   </TSTCT>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runTran(xml);
    expect(issues.length).to.equal(0);
  });

  it("description exceeds 36 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TRAN" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <TSTC>
    <TCODE>ZTRAN</TCODE>
    <PGMNA>ZTRAN</PGMNA>
   </TSTC>
   <TSTCT>
    <SPRSL>E</SPRSL>
    <TCODE>ZTRAN</TCODE>
    <TTEXT>This description is way too long and exceeds 36 chars</TTEXT>
   </TSTCT>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runTran(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("36");
  });

  it("translation description exceeds 36 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TRAN" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <TSTC>
    <TCODE>ZTRAN</TCODE>
    <PGMNA>ZTRAN</PGMNA>
   </TSTC>
   <TSTCT>
    <SPRSL>E</SPRSL>
    <TCODE>ZTRAN</TCODE>
    <TTEXT>Short description</TTEXT>
   </TSTCT>
   <I18N_TPOOL>
    <TSTCT>
     <SPRSL>F</SPRSL>
     <TTEXT>Extra long translation text that exceeds 36 characters</TTEXT>
    </TSTCT>
   </I18N_TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runTran(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("[F]");
    expect(issues[0].getMessage()).to.include("36");
  });

  it("multiple translation descriptions exceed 36 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TRAN" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <TSTC>
    <TCODE>ZTRAN</TCODE>
    <PGMNA>ZTRAN</PGMNA>
   </TSTC>
   <TSTCT>
    <SPRSL>E</SPRSL>
    <TCODE>ZTRAN</TCODE>
    <TTEXT>Short description</TTEXT>
   </TSTCT>
   <I18N_TPOOL>
    <TSTCT>
     <SPRSL>F</SPRSL>
     <TTEXT>Extra long translation text that exceeds 36 characters</TTEXT>
    </TSTCT>
    <TSTCT>
     <SPRSL>D</SPRSL>
     <TTEXT>Sehr lange Beschreibung die 36 Zeichen überschreitet</TTEXT>
    </TSTCT>
   </I18N_TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runTran(xml);
    expect(issues.length).to.equal(2);
  });

  it("translations within 36 characters have no issues", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TRAN" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <TSTC>
    <TCODE>ZTRAN</TCODE>
    <PGMNA>ZTRAN</PGMNA>
   </TSTC>
   <TSTCT>
    <SPRSL>E</SPRSL>
    <TCODE>ZTRAN</TCODE>
    <TTEXT>Short description</TTEXT>
   </TSTCT>
   <I18N_TPOOL>
    <TSTCT>
     <SPRSL>D</SPRSL>
     <TTEXT>Kurze Beschreibung</TTEXT>
    </TSTCT>
   </I18N_TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runTran(xml);
    expect(issues.length).to.equal(0);
  });

});

async function runMsag(xml: string): Promise<Issue[]> {
  const reg = new Registry().addFile(new MemoryFile("zmsag.msag.xml", xml));
  return run(reg);
}

describe("rule, xml_consistency, MSAG message text length", () => {

  it("no issue when message text is within 73 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZMSAG</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>Message class</STEXT>
   </T100A>
   <T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZMSAG</ARBGB>
     <MSGNR>001</MSGNR>
     <TEXT>This is a short message</TEXT>
    </T100>
   </T100>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runMsag(xml);
    expect(issues.length).to.equal(0);
  });

  it("message text exactly 73 characters is ok", async () => {
    const text73 = "1234567890123456789012345678901234567890123456789012345678901234567890123";
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZMSAG</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>Message class</STEXT>
   </T100A>
   <T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZMSAG</ARBGB>
     <MSGNR>001</MSGNR>
     <TEXT>${text73}</TEXT>
    </T100>
   </T100>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runMsag(xml);
    expect(issues.length).to.equal(0);
  });

  it("message text exceeds 73 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZMSAG</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>Message class</STEXT>
   </T100A>
   <T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZMSAG</ARBGB>
     <MSGNR>001</MSGNR>
     <TEXT>This message text is way too long and definitively exceeds the seventy-three char limit</TEXT>
    </T100>
   </T100>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runMsag(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("73");
  });

  it("multiple messages, one exceeds 73 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZMSAG</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>Message class</STEXT>
   </T100A>
   <T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZMSAG</ARBGB>
     <MSGNR>001</MSGNR>
     <TEXT>Short message</TEXT>
    </T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZMSAG</ARBGB>
     <MSGNR>002</MSGNR>
     <TEXT>This message text is way too long and definitively exceeds the seventy-three char limit</TEXT>
    </T100>
   </T100>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runMsag(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("TEXT[002]");
  });

  it("translation message text exceeds 73 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZMSAG</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>Message class</STEXT>
   </T100A>
   <T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZMSAG</ARBGB>
     <MSGNR>001</MSGNR>
     <TEXT>Short message</TEXT>
    </T100>
   </T100>
   <T100_TEXTS>
    <item>
     <SPRSL>F</SPRSL>
     <MSGNR>001</MSGNR>
     <TEXT>This translated text is way too long and definitively exceeds the seventy-three char limit</TEXT>
    </item>
   </T100_TEXTS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runMsag(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("[F]");
    expect(issues[0].getMessage()).to.include("73");
  });

  it("translation message texts within 73 characters have no issues", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZMSAG</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>Message class</STEXT>
   </T100A>
   <T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZMSAG</ARBGB>
     <MSGNR>001</MSGNR>
     <TEXT>Short message</TEXT>
    </T100>
   </T100>
   <T100_TEXTS>
    <item>
     <SPRSL>D</SPRSL>
     <MSGNR>001</MSGNR>
     <TEXT>Kurze Nachricht</TEXT>
    </item>
   </T100_TEXTS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runMsag(xml);
    expect(issues.length).to.equal(0);
  });

});

async function runClas(xml: string): Promise<Issue[]> {
  const reg = new Registry().addFile(new MemoryFile("zcl_test.clas.xml", xml));
  return run(reg);
}

describe("rule, xml_consistency, fields cleared by abapGit", () => {
  function clasXml(extra: string): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test class</DESCRIPT>
    <STATE>1</STATE>${extra}
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`;
  }

  function intfXml(extra: string): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_INTF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOINTERF>
    <CLSNAME>ZIF_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test interface</DESCRIPT>
    <EXPOSURE>2</EXPOSURE>
    <STATE>1</STATE>${extra}
    <UNICODE>X</UNICODE>
   </VSEOINTERF>
  </asx:values>
 </asx:abap>
</abapGit>`;
  }

  async function runIntf(xml: string): Promise<Issue[]> {
    return run(new Registry().addFile(new MemoryFile("zif_test.intf.xml", xml)));
  }

  it("CLAS, no cleared fields", async () => {
    const issues = await runClas(clasXml(""));
    expect(issues.length).to.equal(0);
  });

  it("CLAS, AUTHOR and CREATEDON", async () => {
    const issues = await runClas(clasXml("\n    <AUTHOR>LARS</AUTHOR>\n    <CREATEDON>20240101</CREATEDON>"));
    expect(issues.length).to.equal(2);
    expect(issues[0].getMessage()).to.contain("AUTHOR");
    expect(issues[1].getMessage()).to.contain("CREATEDON");
  });

  it("CLAS, CLSFINAL and EXPOSURE", async () => {
    const issues = await runClas(clasXml("\n    <CLSFINAL>X</CLSFINAL>\n    <EXPOSURE>2</EXPOSURE>"));
    expect(issues.length).to.equal(2);
  });

  it("CLAS, empty element", async () => {
    const issues = await runClas(clasXml("\n    <VERSION/>"));
    expect(issues.length).to.equal(1);
  });

  it("INTF, no cleared fields, EXPOSURE is kept", async () => {
    const issues = await runIntf(intfXml(""));
    expect(issues.length).to.equal(0);
  });

  it("INTF, CHANGEDBY", async () => {
    const issues = await runIntf(intfXml("\n    <CHANGEDBY>LARS</CHANGEDBY>"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("CHANGEDBY");
  });
});

describe("rule, xml_consistency, documentation line length", () => {
  function clasXml(line: string): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test class</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
   <LINES>
    <TLINE>
     <TDFORMAT>*</TDFORMAT>
     <TDLINE>${line}</TDLINE>
    </TLINE>
   </LINES>
  </asx:values>
 </asx:abap>
</abapGit>`;
  }

  it("72 characters, ok", async () => {
    const issues = await runClas(clasXml("Configuration framework (ZCL_NOVA_CFG_WRITER) or the maintenance dialog"));
    expect(issues.length).to.equal(0);
  });

  it("72 characters with entity, ok", async () => {
    const issues = await runClas(clasXml("Configuration framework (ZCL_NOVA_CFG_WRITER) or the maintenance dialog&apos;"));
    expect(issues.length).to.equal(0);
  });

  it("73 characters with entity, error", async () => {
    const issues = await runClas(clasXml("Configuration framework (ZCL_NOVA_CFG_WRITER) or the maintenance dialog&apos;s"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("actual: 73");
    expect(issues[0].getStart().getRow()).to.equal(17);
  });

  it("INTF, too long", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_INTF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOINTERF>
    <CLSNAME>ZIF_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test interface</DESCRIPT>
    <EXPOSURE>2</EXPOSURE>
    <STATE>1</STATE>
    <UNICODE>X</UNICODE>
   </VSEOINTERF>
   <LINES>
    <TLINE>
     <TDFORMAT>*</TDFORMAT>
     <TDLINE>${"A".repeat(80)}</TDLINE>
    </TLINE>
   </LINES>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await run(new Registry().addFile(new MemoryFile("zif_test.intf.xml", xml)));
    expect(issues.length).to.equal(1);
  });
});

describe("rule, xml_consistency, CLAS text element length", () => {

  it("no issue when text element entry is within its LENGTH", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test class</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
   <TPOOL>
    <item>
     <ID>I</ID>
     <KEY>001</KEY>
     <ENTRY>Short text</ENTRY>
     <LENGTH>50</LENGTH>
    </item>
   </TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runClas(xml);
    expect(issues.length).to.equal(0);
  });

  it("text element entry exactly at LENGTH limit is ok", async () => {
    const entry50 = "12345678901234567890123456789012345678901234567890";
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test class</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
   <TPOOL>
    <item>
     <ID>I</ID>
     <KEY>001</KEY>
     <ENTRY>${entry50}</ENTRY>
     <LENGTH>50</LENGTH>
    </item>
   </TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runClas(xml);
    expect(issues.length).to.equal(0);
  });

  it("text element entry exceeds its LENGTH", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test class</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
   <TPOOL>
    <item>
     <ID>I</ID>
     <KEY>001</KEY>
     <ENTRY>This text is longer than ten chars</ENTRY>
     <LENGTH>10</LENGTH>
    </item>
   </TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runClas(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("ENTRY[001]");
    expect(issues[0].getMessage()).to.include("10");
  });

  it("translation text element entry exceeds its LENGTH", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test class</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
   <TPOOL>
    <item>
     <ID>I</ID>
     <KEY>001</KEY>
     <ENTRY>Short text</ENTRY>
     <LENGTH>20</LENGTH>
    </item>
   </TPOOL>
   <I18N_TPOOL>
    <item>
     <LANGUAGE>F</LANGUAGE>
     <TEXTPOOL>
      <item>
       <ID>I</ID>
       <KEY>001</KEY>
       <ENTRY>Traduction beaucoup trop longue</ENTRY>
       <LENGTH>20</LENGTH>
      </item>
     </TEXTPOOL>
    </item>
   </I18N_TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runClas(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("[F]");
    expect(issues[0].getMessage()).to.include("ENTRY[001]");
  });

  it("translation text element within LENGTH has no issues", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test class</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
   <TPOOL>
    <item>
     <ID>I</ID>
     <KEY>001</KEY>
     <ENTRY>Short text</ENTRY>
     <LENGTH>50</LENGTH>
    </item>
   </TPOOL>
   <I18N_TPOOL>
    <item>
     <LANGUAGE>D</LANGUAGE>
     <TEXTPOOL>
      <item>
       <ID>I</ID>
       <KEY>001</KEY>
       <ENTRY>Kurzer Text</ENTRY>
       <LENGTH>50</LENGTH>
      </item>
     </TEXTPOOL>
    </item>
   </I18N_TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runClas(xml);
    expect(issues.length).to.equal(0);
  });

});

async function runProg(xml: string): Promise<Issue[]> {
  const reg = new Registry().addFile(new MemoryFile("zprog.prog.xml", xml));
  return run(reg);
}

describe("rule, xml_consistency, PROG text element length", () => {

  it("no issue when all entries are within their LENGTH", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>ZPROG</NAME>
    <SUBC>1</SUBC>
    <FIXPT>X</FIXPT>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
   <TPOOL>
    <item>
     <ID>I</ID>
     <KEY>001</KEY>
     <ENTRY>Short text</ENTRY>
     <LENGTH>50</LENGTH>
    </item>
    <item>
     <ID>S</ID>
     <KEY>P_PARAM</KEY>
     <ENTRY>Parameter</ENTRY>
     <LENGTH>20</LENGTH>
    </item>
   </TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runProg(xml);
    expect(issues.length).to.equal(0);
  });

  it("text symbol entry exceeds its LENGTH", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>ZPROG</NAME>
    <SUBC>1</SUBC>
    <FIXPT>X</FIXPT>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
   <TPOOL>
    <item>
     <ID>I</ID>
     <KEY>001</KEY>
     <ENTRY>This text is longer than ten chars</ENTRY>
     <LENGTH>10</LENGTH>
    </item>
   </TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runProg(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("ENTRY[001]");
    expect(issues[0].getMessage()).to.include("10");
  });

  it("translation text entry exceeds its LENGTH", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>ZPROG</NAME>
    <SUBC>1</SUBC>
    <FIXPT>X</FIXPT>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
   <TPOOL>
    <item>
     <ID>I</ID>
     <KEY>001</KEY>
     <ENTRY>Short text</ENTRY>
     <LENGTH>20</LENGTH>
    </item>
   </TPOOL>
   <I18N_TPOOL>
    <item>
     <LANGUAGE>F</LANGUAGE>
     <TEXTPOOL>
      <item>
       <ID>I</ID>
       <KEY>001</KEY>
       <ENTRY>Translated text that is way too long</ENTRY>
       <LENGTH>20</LENGTH>
      </item>
     </TEXTPOOL>
    </item>
   </I18N_TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runProg(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("[F]");
    expect(issues[0].getMessage()).to.include("ENTRY[001]");
  });

  it("translation text entry within LENGTH has no issues", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>ZPROG</NAME>
    <SUBC>1</SUBC>
    <FIXPT>X</FIXPT>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
   <TPOOL>
    <item>
     <ID>I</ID>
     <KEY>001</KEY>
     <ENTRY>Short text</ENTRY>
     <LENGTH>50</LENGTH>
    </item>
   </TPOOL>
   <I18N_TPOOL>
    <item>
     <LANGUAGE>D</LANGUAGE>
     <TEXTPOOL>
      <item>
       <ID>I</ID>
       <KEY>001</KEY>
       <ENTRY>Kurzer Text</ENTRY>
       <LENGTH>50</LENGTH>
      </item>
     </TEXTPOOL>
    </item>
   </I18N_TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runProg(xml);
    expect(issues.length).to.equal(0);
  });

});

async function runDoma(xml: string): Promise<Issue[]> {
  const reg = new Registry().addFile(new MemoryFile("zdoma.doma.xml", xml));
  return run(reg);
}

describe("rule, xml_consistency, DOMA text lengths", () => {

  it("no issues when all texts are within 60 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>ZDOMA</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000001</LENG>
    <DDTEXT>Short description</DDTEXT>
   </DD01V>
   <DD07V_TAB>
    <DD07V>
     <VALPOS>0001</VALPOS>
     <DDLANGUAGE>E</DDLANGUAGE>
     <DDTEXT>Not Checked</DDTEXT>
    </DD07V>
   </DD07V_TAB>
   <DD07_TEXTS>
    <item>
     <VALPOS>0001</VALPOS>
     <DDLANGUAGE>D</DDLANGUAGE>
     <DDTEXT>Nicht geprüft</DDTEXT>
    </item>
   </DD07_TEXTS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDoma(xml);
    expect(issues.length).to.equal(0);
  });

  it("DD01V DDTEXT exceeds 60 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>ZDOMA</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000001</LENG>
    <DDTEXT>This description is way too long and definitely exceeds sixty characters total</DDTEXT>
   </DD01V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDoma(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("DDTEXT");
  });

  it("DD01V DDTEXT exactly 60 characters is ok", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>ZDOMA</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000001</LENG>
    <DDTEXT>123456789012345678901234567890123456789012345678901234567890</DDTEXT>
   </DD01V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDoma(xml);
    expect(issues.length).to.equal(0);
  });

  it("DD07V fixed value DDTEXT exceeds 60 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>ZDOMA</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000001</LENG>
    <DDTEXT>Short description</DDTEXT>
   </DD01V>
   <DD07V_TAB>
    <DD07V>
     <VALPOS>0001</VALPOS>
     <DDLANGUAGE>E</DDLANGUAGE>
     <DDTEXT>This fixed value description is way too long and exceeds the sixty character limit</DDTEXT>
    </DD07V>
   </DD07V_TAB>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDoma(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("DDTEXT");
  });

  it("DD07_TEXTS translation DDTEXT exceeds 60 characters", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>ZDOMA</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000001</LENG>
    <DDTEXT>Short description</DDTEXT>
   </DD01V>
   <DD07V_TAB>
    <DD07V>
     <VALPOS>0001</VALPOS>
     <DDLANGUAGE>E</DDLANGUAGE>
     <DDTEXT>Not Checked</DDTEXT>
    </DD07V>
   </DD07V_TAB>
   <DD07_TEXTS>
    <item>
     <VALPOS>0001</VALPOS>
     <DDLANGUAGE>F</DDLANGUAGE>
     <DDTEXT>Ce texte de traduction est beaucoup trop long et dépasse la limite de soixante caractères</DDTEXT>
    </item>
   </DD07_TEXTS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDoma(xml);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("[F]");
    expect(issues[0].getMessage()).to.include("DDTEXT");
  });

  it("multiple violations across DD01V, DD07V_TAB and DD07_TEXTS", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>ZDOMA</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000001</LENG>
    <DDTEXT>This description is way too long and definitely exceeds sixty characters total</DDTEXT>
   </DD01V>
   <DD07V_TAB>
    <DD07V>
     <VALPOS>0001</VALPOS>
     <DDLANGUAGE>E</DDLANGUAGE>
     <DDTEXT>This fixed value description is way too long and exceeds the sixty character limit</DDTEXT>
    </DD07V>
   </DD07V_TAB>
   <DD07_TEXTS>
    <item>
     <VALPOS>0001</VALPOS>
     <DDLANGUAGE>D</DDLANGUAGE>
     <DDTEXT>Dieser Übersetzungstext ist viel zu lang und überschreitet das Limit von sechzig Zeichen</DDTEXT>
    </item>
   </DD07_TEXTS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDoma(xml);
    expect(issues.length).to.equal(3);
  });

  it("no issues when no fixed values or translations present", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>ZDOMA</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000001</LENG>
    <DDTEXT>Short description</DDTEXT>
   </DD01V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runDoma(xml);
    expect(issues.length).to.equal(0);
  });

});

async function runEnqu(parameters: string): Promise<Issue[]> {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_ENQU" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD25V>
    <VIEWNAME>EZENQU</VIEWNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <AGGTYPE>E</AGGTYPE>
    <ROOTTAB>ZENQU</ROOTTAB>
    <DDTEXT>Test</DDTEXT>
   </DD25V>
   <DD27P_TABLE>
    ${parameters}
   </DD27P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
  const reg = new Registry().addFile(new MemoryFile("ezenqu.enqu.xml", xml));
  return run(reg);
}

describe("rule, xml_consistency, ENQU lock parameter name length", () => {

  it("no issues when parameter names are within limit", async () => {
    const issues = await runEnqu(`<DD27P>
     <VIEWNAME>EZENQU</VIEWNAME>
     <OBJPOS>0001</OBJPOS>
     <VIEWFIELD>SIXTEENCHARACTER</VIEWFIELD>
     <TABNAME>ZENQU</TABNAME>
     <FIELDNAME>SIXTEENCHARACTER</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ENQMODE>E</ENQMODE>
    </DD27P>`);
    expect(issues.length).to.equal(0);
  });

  it("errors when parameter name is too long", async () => {
    const issues = await runEnqu(`<DD27P>
     <VIEWNAME>EZENQU</VIEWNAME>
     <OBJPOS>0001</OBJPOS>
     <VIEWFIELD>SEVENTEENCHARACTE</VIEWFIELD>
     <TABNAME>ZENQU</TABNAME>
     <FIELDNAME>SEVENTEENCHARACTE</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ENQMODE>E</ENQMODE>
    </DD27P>`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(
      "Lock parameter SEVENTEENCHARACTE exceeds maximum length of 16 characters (actual: 17)");
  });

  it("errors for each too long parameter name", async () => {
    const issues = await runEnqu(`<DD27P>
     <VIEWNAME>EZENQU</VIEWNAME>
     <OBJPOS>0001</OBJPOS>
     <VIEWFIELD>MANDT</VIEWFIELD>
     <TABNAME>ZENQU</TABNAME>
     <FIELDNAME>MANDT</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ENQMODE>E</ENQMODE>
    </DD27P>
    <DD27P>
     <VIEWNAME>EZENQU</VIEWNAME>
     <OBJPOS>0002</OBJPOS>
     <VIEWFIELD>THIS_PARAMETER_NAME_IS_TOO_LON</VIEWFIELD>
     <TABNAME>ZENQU</TABNAME>
     <FIELDNAME>THIS_PARAMETER_NAME_IS_TOO_LON</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ENQMODE>E</ENQMODE>
    </DD27P>
    <DD27P>
     <VIEWNAME>EZENQU</VIEWNAME>
     <OBJPOS>0003</OBJPOS>
     <VIEWFIELD>ANOTHER_LONG_PARAMETER</VIEWFIELD>
     <TABNAME>ZENQU</TABNAME>
     <FIELDNAME>ANOTHER_LONG_PARAMETER</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ENQMODE>E</ENQMODE>
    </DD27P>`);
    expect(issues.length).to.equal(2);
  });

  it("no issues when no parameters present", async () => {
    const issues = await runEnqu("");
    expect(issues.length).to.equal(0);
  });

});

describe("rule, xml_consistency, DEVC filename", () => {
  const devc = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DEVC" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DEVC>
    <CTEXT>Package</CTEXT>
   </DEVC>
  </asx:values>
 </asx:abap>
</abapGit>`;

  it("package.devc.xml, ok", async () => {
    const reg = new Registry().addFile(new MemoryFile("/src/package.devc.xml", devc));
    const issues = await run(reg);
    expect(issues.length).to.equal(0);
  });

  it("zfoo.devc.xml, error", async () => {
    const reg = new Registry().addFile(new MemoryFile("/src/zfoo.devc.xml", devc));
    const issues = await run(reg);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("package.devc.xml");
  });

});

describe("rule, xml_consistency, duplicate descriptions", () => {
  function compotx(cmpname: string, langu: string, descript: string): string {
    return `
    <SEOCOMPOTX>
     <CMPNAME>${cmpname}</CMPNAME>
     <LANGU>${langu}</LANGU>
     <DESCRIPT>${descript}</DESCRIPT>
    </SEOCOMPOTX>`;
  }

  function subcotx(cmpname: string, sconame: string, langu: string, descript: string): string {
    return `
    <SEOSUBCOTX>
     <CMPNAME>${cmpname}</CMPNAME>
     <SCONAME>${sconame}</SCONAME>
     <LANGU>${langu}</LANGU>
     <DESCRIPT>${descript}</DESCRIPT>
    </SEOSUBCOTX>`;
  }

  function classtx(langu: string, descript: string): string {
    return `
    <SEOCLASSTX>
     <CLSNAME>ZCL_TEST</CLSNAME>
     <LANGU>${langu}</LANGU>
     <DESCRIPT>${descript}</DESCRIPT>
    </SEOCLASSTX>`;
  }

  function clasXml(descriptions: string, sub: string, cls = ""): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test class</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>${cls ? `
   <DESCRIPTIONS_CLASS>${cls}
   </DESCRIPTIONS_CLASS>` : ""}${descriptions ? `
   <DESCRIPTIONS>${descriptions}
   </DESCRIPTIONS>` : ""}${sub ? `
   <DESCRIPTIONS_SUB>${sub}
   </DESCRIPTIONS_SUB>` : ""}
  </asx:values>
 </asx:abap>
</abapGit>`;
  }

  it("CLAS, unique keys, ok", async () => {
    const issues = await runClas(clasXml(
      compotx("RUN", "E", "Run") + compotx("RUN", "D", "Laufen") + compotx("STOP", "E", "Stop"),
      subcotx("RUN", "IV_VALUE", "E", "Value") + subcotx("RUN", "IV_OTHER", "E", "Other") + subcotx("STOP", "IV_VALUE", "E", "Value"),
      classtx("E", "Test class") + classtx("D", "Testklasse")));
    expect(issues.length).to.equal(0);
  });

  it("CLAS, single entries, ok", async () => {
    const issues = await runClas(clasXml(compotx("RUN", "E", "Run"), subcotx("RUN", "IV_VALUE", "E", "Value")));
    expect(issues.length).to.equal(0);
  });

  it("CLAS, duplicate DESCRIPTIONS and DESCRIPTIONS_SUB", async () => {
    const issues = await runClas(clasXml(
      compotx("RUN", "E", "First text") + compotx("RUN", "E", "Second text"),
      subcotx("RUN", "IV_VALUE", "E", "Value") + subcotx("RUN", "IV_VALUE", "E", "Value again")));
    expect(issues.length).to.equal(2);
    expect(issues[0].getMessage()).to.equal("Duplicate description in DESCRIPTIONS for RUN (language E)");
    expect(issues[1].getMessage()).to.equal("Duplicate description in DESCRIPTIONS_SUB for RUN / IV_VALUE (language E)");
  });

  it("CLAS, three times the same key reports once", async () => {
    const issues = await runClas(clasXml(compotx("RUN", "E", "A") + compotx("RUN", "E", "B") + compotx("RUN", "E", "C"), ""));
    expect(issues.length).to.equal(1);
  });

  it("CLAS, duplicate DESCRIPTIONS_CLASS", async () => {
    const issues = await runClas(clasXml("", "", classtx("D", "Testklasse") + classtx("D", "Noch eine")));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Duplicate description in DESCRIPTIONS_CLASS for language D");
  });

  it("INTF, duplicate DESCRIPTIONS", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_INTF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOINTERF>
    <CLSNAME>ZIF_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Test interface</DESCRIPT>
    <EXPOSURE>2</EXPOSURE>
    <STATE>1</STATE>
    <UNICODE>X</UNICODE>
   </VSEOINTERF>
   <DESCRIPTIONS>${compotx("RUN", "E", "First") + compotx("RUN", "E", "Second")}
   </DESCRIPTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await run(new Registry().addFile(new MemoryFile("zif_test.intf.xml", xml)));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("RUN (language E)");
  });
});

describe("rule, xml_consistency, shorttext synchronized and DESCRIPT", () => {
  function clas(descript: string, langu = "E"): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_LARS</CLSNAME>
    <LANGU>${langu}</LANGU>
    <DESCRIPT>${descript}</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`;
  }

  function intf(descript: string): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_INTF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOINTERF>
    <CLSNAME>ZIF_LARS</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>${descript}</DESCRIPT>
    <EXPOSURE>2</EXPOSURE>
    <STATE>1</STATE>
    <UNICODE>X</UNICODE>
   </VSEOINTERF>
  </asx:values>
 </asx:abap>
</abapGit>`;
  }

  async function runClas(doc: string, descript: string, langu = "E") {
    const abap = `${doc}
CLASS zcl_lars DEFINITION PUBLIC CREATE PUBLIC.
ENDCLASS.
CLASS zcl_lars IMPLEMENTATION.
ENDCLASS.`;
    const reg = new Registry()
      .addFile(new MemoryFile("zcl_lars.clas.xml", clas(descript, langu)))
      .addFile(new MemoryFile("zcl_lars.clas.abap", abap));
    return run(reg);
  }

  it("CLAS, shorttext differs from DESCRIPT", async () => {
    const issues = await runClas(`"! <p class="shorttext synchronized" lang="en">Old text</p>`, "New text");
    expect(issues.length).to.equal(1);
    expect(issues[0].getFilename()).to.equal("zcl_lars.clas.abap");
    expect(issues[0].getStart().getRow()).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`"Old text"`);
    expect(issues[0].getMessage()).to.contain(`"New text"`);
  });

  it("CLAS, shorttext in the second line of the ABAP Doc block", async () => {
    const issues = await runClas(`"! Some documentation
"! <p class="shorttext synchronized">Old text</p>`, "New text");
    expect(issues.length).to.equal(1);
    expect(issues[0].getStart().getRow()).to.equal(2);
  });

  it("CLAS, shorttext equals DESCRIPT", async () => {
    const issues = await runClas(`"! <p class="shorttext synchronized" lang="en">Same text</p>`, "Same text");
    expect(issues.length).to.equal(0);
  });

  it("CLAS, entities, equal after decoding", async () => {
    const issues = await runClas(`"! <p class="shorttext synchronized" lang="en">Read &amp; write &lt;xml&gt;</p>`,
                                 "Read &amp; write &lt;xml&gt;");
    expect(issues.length).to.equal(0);
  });

  it("CLAS, plain shorttext, not synchronized", async () => {
    const issues = await runClas(`"! <p class="shorttext">Old text</p>`, "New text");
    expect(issues.length).to.equal(0);
  });

  it("CLAS, no ABAP Doc", async () => {
    const issues = await runClas(``, "New text");
    expect(issues.length).to.equal(0);
  });

  it("CLAS, ABAP Doc not directly in front of the definition", async () => {
    const issues = await runClas(`"! <p class="shorttext synchronized">Old text</p>
`, "New text");
    expect(issues.length).to.equal(0);
  });

  it("CLAS, shorttext in another language than the XML", async () => {
    const issues = await runClas(`"! <p class="shorttext synchronized" lang="de">Alter Text</p>`, "New text");
    expect(issues.length).to.equal(0);
  });

  it("INTF, shorttext differs from DESCRIPT", async () => {
    const abap = `"! <p class="shorttext synchronized" lang="en">Old text</p>
INTERFACE zif_lars PUBLIC.
ENDINTERFACE.`;
    const reg = new Registry()
      .addFile(new MemoryFile("zif_lars.intf.xml", intf("New text")))
      .addFile(new MemoryFile("zif_lars.intf.abap", abap));
    const issues = await run(reg);
    expect(issues.length).to.equal(1);
    expect(issues[0].getFilename()).to.equal("zif_lars.intf.abap");
  });

  it("INTF, shorttext equals DESCRIPT", async () => {
    const abap = `"! <p class="shorttext synchronized" lang="en">Same text</p>
INTERFACE zif_lars PUBLIC.
ENDINTERFACE.`;
    const reg = new Registry()
      .addFile(new MemoryFile("zif_lars.intf.xml", intf("Same text")))
      .addFile(new MemoryFile("zif_lars.intf.abap", abap));
    const issues = await run(reg);
    expect(issues.length).to.equal(0);
  });
});
