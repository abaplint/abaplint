import {MemoryFile} from "../../../src/files/memory_file";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {Registry} from "../../../src/registry";
import {IRegistry} from "../../../src/_iregistry";

// a push channel application with its handler class, and a messaging channel application
// whose channel the same class may send and receive on
describe("Rename SAPC, SAMC", () => {

  const sapc = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SAPC" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <SAPC>
    <HEADER>
     <APPLICATION_ID>ZFOO_APC</APPLICATION_ID>
     <VERSION>A</VERSION>
     <PATH>/sap/bc/apc/sap/zfoo_apc</PATH>
     <CLASS_NAME>ZCL_FOO_WS</CLASS_NAME>
     <APPLICATION_VERSION>1</APPLICATION_VERSION>
    </HEADER>
    <TEXT>
     <APPLICATION_ID>ZFOO_APC</APPLICATION_ID>
     <VERSION>A</VERSION>
     <LANG>E</LANG>
     <DESCRIPTION>foo push channel</DESCRIPTION>
    </TEXT>
   </SAPC>
  </asx:values>
 </asx:abap>
</abapGit>`;

  const samc = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SAMC" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <SAMC>
    <HEADER>
     <APPLICATION_ID>ZFOO_AMC</APPLICATION_ID>
     <VERSION>A</VERSION>
    </HEADER>
    <TEXT>
     <APPLICATION_ID>ZFOO_AMC</APPLICATION_ID>
     <VERSION>A</VERSION>
     <LANG>E</LANG>
     <DESCRIPTION>foo messaging channel</DESCRIPTION>
    </TEXT>
    <CHANNELS>
     <AMC_CHANNEL>
      <APPLICATION_ID>ZFOO_AMC</APPLICATION_ID>
      <VERSION>A</VERSION>
      <CHANNEL_ID>/zfoo_amc</CHANNEL_ID>
      <SCOPE>C</SCOPE>
      <MESSAGE_TYPE_ID>TEXT</MESSAGE_TYPE_ID>
     </AMC_CHANNEL>
    </CHANNELS>
    <AUTHORITIES>
     <AMC_CHNL_AUTH>
      <APPLICATION_ID>ZFOO_AMC</APPLICATION_ID>
      <VERSION>A</VERSION>
      <NR>1</NR>
      <CHANNEL_ID>/zfoo_amc</CHANNEL_ID>
      <PROGRAM_ID>ZCL_FOO_WS====================CP</PROGRAM_ID>
      <ACTIVITY>S</ACTIVITY>
     </AMC_CHNL_AUTH>
     <AMC_CHNL_AUTH>
      <APPLICATION_ID>ZFOO_AMC</APPLICATION_ID>
      <VERSION>A</VERSION>
      <NR>2</NR>
      <CHANNEL_ID>/zfoo_amc</CHANNEL_ID>
      <PROGRAM_ID>ZCL_FOO_WS_OTHER==============CP</PROGRAM_ID>
      <ACTIVITY>C</ACTIVITY>
     </AMC_CHNL_AUTH>
    </AUTHORITIES>
   </SAMC>
  </asx:values>
 </asx:abap>
</abapGit>`;

  const clas = `CLASS zcl_foo_ws DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CONSTANTS c_application_id TYPE string VALUE 'ZFOO_AMC'.
ENDCLASS.
CLASS zcl_foo_ws IMPLEMENTATION.
ENDCLASS.`;

  const clasXML = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_FOO_WS</CLSNAME>
    <LANGU>E</LANGU>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`;

  function build(): IRegistry {
    return new Registry().addFiles([
      new MemoryFile("src/zfoo_apc.sapc.xml", sapc),
      new MemoryFile("src/zfoo_amc.samc.xml", samc),
      new MemoryFile("src/zcl_foo_ws.clas.abap", clas),
      new MemoryFile("src/zcl_foo_ws.clas.xml", clasXML),
    ]).parse();
  }

  function raw(reg: IRegistry, filename: string): string {
    const file = reg.getFileByName(filename);
    expect(file, filename).to.not.equal(undefined);
    return file!.getRaw();
  }

  it("SAPC, the application and its path", () => {
    const reg = build();
    new Renamer(reg).rename("SAPC", "zfoo_apc", "zbar_apc");

    const xml = raw(reg, "src/zbar_apc.sapc.xml");
    expect(xml).to.include("<APPLICATION_ID>ZBAR_APC</APPLICATION_ID>");
    expect(xml).to.include("<PATH>/sap/bc/apc/sap/zbar_apc</PATH>");
    expect(xml).to.include("<CLASS_NAME>ZCL_FOO_WS</CLASS_NAME>");
    expect(xml).to.not.include("ZFOO_APC");
  });

  it("SAMC, every APPLICATION_ID, the channels keep their ids", () => {
    const reg = build();
    new Renamer(reg).rename("SAMC", "zfoo_amc", "zbar_amc");

    const xml = raw(reg, "src/zbar_amc.samc.xml");
    expect(xml.match(/<APPLICATION_ID>ZBAR_AMC<\/APPLICATION_ID>/g)?.length).to.equal(5);
    expect(xml).to.not.include("<APPLICATION_ID>ZFOO_AMC");
    expect(xml).to.include("<CHANNEL_ID>/zfoo_amc</CHANNEL_ID>");
  });

  it("CLAS, the handler class of the push channel and the class pool authorized for the channel", () => {
    const reg = build();
    new Renamer(reg).rename("CLAS", "zcl_foo_ws", "zcl_bar_socket");

    expect(raw(reg, "src/zfoo_apc.sapc.xml")).to.include("<CLASS_NAME>ZCL_BAR_SOCKET</CLASS_NAME>");
    const amc = raw(reg, "src/zfoo_amc.samc.xml");
    expect(amc).to.include("<PROGRAM_ID>ZCL_BAR_SOCKET================CP</PROGRAM_ID>");
    // another class whose name starts the same
    expect(amc).to.include("<PROGRAM_ID>ZCL_FOO_WS_OTHER==============CP</PROGRAM_ID>");
  });

  it("all three, the old application id in the class with the literals setting", () => {
    const reg = build();
    const renamer = new Renamer(reg);
    renamer.rename("SAPC", "zfoo_apc", "zbar_apc");
    renamer.rename("SAMC", "zfoo_amc", "zbar_amc");
    renamer.rename("CLAS", "zcl_foo_ws", "zcl_bar_ws");
    renamer.renameBySettings({patterns: [], literals: true});

    expect(reg.getObjectCount().normal).to.equal(3);
    expect(raw(reg, "src/zcl_bar_ws.clas.abap")).to.include("VALUE 'ZBAR_AMC'.");
    const issues = reg.findIssues().filter(i => i.getKey() === "parser_error" || i.getKey() === "check_syntax");
    expect(issues.length).to.equal(0);
  });

});
