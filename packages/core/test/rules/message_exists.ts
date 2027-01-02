import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {MessageExistsRule} from "../../src/rules";
import {expect} from "chai";
import {Issue} from "../../src/issue";
import {Config} from "../../src/config";
import {ABAPObject} from "../../src/objects/_abap_object";

async function run(abap: string): Promise<readonly Issue[]> {
  const xml =
    "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n" +
    "<abapGit version=\"v1.0.0\" serializer=\"LCL_OBJECT_MSAG\" serializer_version=\"v1.0.0\">\n" +
    " <asx:abap xmlns:asx=\"http://www.sap.com/abapxml\" version=\"1.0\">\n" +
    "  <asx:values>\n" +
    "   <T100A>\n" +
    "    <ARBGB>ZAG_UNIT_TEST</ARBGB>\n" +
    "    <MASTERLANG>E</MASTERLANG>\n" +
    "    <STEXT>test</STEXT>\n" +
    "   </T100A>\n" +
    "   <T100>\n" +
    "    <T100>\n" +
    "     <SPRSL>E</SPRSL>\n" +
    "     <ARBGB>ZAG_UNIT_TEST</ARBGB>\n" +
    "     <MSGNR>000</MSGNR>\n" +
    "     <TEXT>hello world</TEXT>\n" +
    "    </T100>\n" +
    "    <T100>\n" +
    "     <SPRSL>E</SPRSL>\n" +
    "     <ARBGB>ZAG_UNIT_TEST</ARBGB>\n" +
    "     <MSGNR>001</MSGNR>\n" +
    "     <TEXT>param &amp;</TEXT>\n" +
    "    </T100>\n" +
    "    <T100><SPRSL>E</SPRSL><ARBGB>ZAG_UNIT_TEST</ARBGB><MSGNR>002</MSGNR><TEXT>&amp;1 &amp;2 &amp;1 &amp;1</TEXT></T100>\n" +
    "   </T100>\n" +
    "  </asx:values>\n" +
    " </asx:abap>\n" +
    "</abapGit>";

  const reg = new Registry();
  reg.addFile(new MemoryFile("zfoobar.prog.abap", abap));
  reg.addFile(new MemoryFile("zag_unit_test.msag.xml", xml));
  await reg.parseAsync();
  return new MessageExistsRule().initialize(reg).run(reg.getFirstObject()!);
}

describe("Rule message_exists", () => {
  it("parser error", async () => {
    const abap = "sfsdfd";
    const issues = await run(abap);
    expect(issues.length).to.equals(0);
  });

  it("zero issues", async () => {
    const abap = "WRITE hello.";
    const issues = await run(abap);
    expect(issues.length).to.equals(0);
  });

  it("REPORT, message class not found, and not in error namespace", async () => {
    const abap = "REPORT zfoobar MESSAGE-ID asdf.";
    const issues = await run(abap);
    expect(issues.length).to.equals(0);
  });

  it("REPORT, message class not found, in error namespace", async () => {
    const abap = "REPORT zfoobar MESSAGE-ID zasdf.";
    const issues = await run(abap);
    expect(issues.length).to.equals(1);
  });

  it("REPORT, message class found", async () => {
    const abap = "REPORT zfoobar MESSAGE-ID zag_unit_test.";
    const issues = await run(abap);
    expect(issues.length).to.equals(0);
  });

  it("MESSAGE, class not found", async () => {
    const abap = "MESSAGE e000(zsdf).";
    const issues = await run(abap);
    expect(issues.length).to.equals(1);
  });

  it("MESSAGE, number not found", async () => {
    const abap = "MESSAGE e123(zag_unit_test).";
    const issues = await run(abap);
    expect(issues.length).to.equals(1);
  });

  it("MESSAGE, number", async () => {
    const abap = "MESSAGE e000(zag_unit_test).";
    const issues = await run(abap);
    expect(issues.length).to.equals(0);
  });

  it("MESSAGE, escaped name", async () => {
    const xml =
      "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n" +
      "<abapGit version=\"v1.0.0\" serializer=\"LCL_OBJECT_MSAG\" serializer_version=\"v1.0.0\">\n" +
      " <asx:abap xmlns:asx=\"http://www.sap.com/abapxml\" version=\"1.0\">\n" +
      "  <asx:values>\n" +
      "   <T100A>\n" +
      "    <ARBGB>&gt;6</ARBGB>\n" +
      "    <MASTERLANG>D</MASTERLANG>\n" +
      "    <STEXT>test</STEXT>\n" +
      "   </T100A>\n" +
      "   <T100>\n" +
    `<T100>
     <SPRSL>E</SPRSL>
     <ARBGB>&gt;6</ARBGB>
     <MSGNR>001</MSGNR>
     <TEXT>foobar</TEXT>
    </T100>` +
      "   </T100>\n" +
      "  </asx:values>\n" +
      " </asx:abap>\n" +
      "</abapGit>";

    const reg = new Registry();
    reg.addFile(new MemoryFile("zfoobar.prog.abap", "MESSAGE e001(>6)."));
    reg.addFile(new MemoryFile("%3e6.msag.xml", xml));
    await reg.parseAsync();
    const issues = new MessageExistsRule().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(0);
  });

  it("RAISE, variant 1, not found", async () => {
    const abap = "RAISE EXCEPTION TYPE cx_foobar MESSAGE e000(zsdf).";
    const issues = await run(abap);
    expect(issues.length).to.equals(1);
  });

  it("RAISE, variant 1, found", async () => {
    const abap = "RAISE EXCEPTION TYPE cx_foobar MESSAGE e000(zag_unit_test).";
    const issues = await run(abap);
    expect(issues.length).to.equals(0);
  });

  it("RAISE, variant 2, not found", async () => {
    const abap = "RAISE EXCEPTION TYPE cx_foobar MESSAGE ID 'ZSDF' NUMBER '000'.";
    const issues = await run(abap);
    expect(issues.length).to.equals(1);
  });

  it("RAISE, variant 3, not found", async () => {
    const abap = "RAISE EXCEPTION TYPE cx_foobar MESSAGE ID 'ZSDF' NUMBER 000.";
    const issues = await run(abap);
    expect(issues.length).to.equals(1);
  });

  it("RAISE, variant 2, found", async () => {
    const abap = "RAISE EXCEPTION TYPE cx_foobar MESSAGE ID 'ZAG_UNIT_TEST' NUMBER '000'.";
    const issues = await run(abap);
    expect(issues.length).to.equals(0);
  });

  it("MESSAGE variant, not found", async () => {
    const abap = "MESSAGE ID 'ZSDF' TYPE 'E' NUMBER '000'.";
    const issues = await run(abap);
    expect(issues.length).to.equals(1);
  });

  it("MESSAGE variant, found", async () => {
    const abap = "MESSAGE ID 'ZAG_UNIT_TEST' TYPE 'E' NUMBER '000'.";
    const issues = await run(abap);
    expect(issues.length).to.equals(0);
  });

  it("wrong number of placeholders", async () => {
    const abap = "MESSAGE ID 'ZAG_UNIT_TEST' TYPE 'E' NUMBER '001'.";
    const issues = await run(abap);
    expect(issues.length).to.equals(1);
  });

  it("ok placeholders", async () => {
    const abap = "MESSAGE ID 'ZAG_UNIT_TEST' TYPE 'E' NUMBER '001' WITH 1.";
    const issues = await run(abap);
    expect(issues.length).to.equals(0);
  });

  it("repeated numbered placeholders use two parameters", async () => {
    expect((await run("MESSAGE e002(zag_unit_test) WITH 1 2.")).length).to.equal(0);
    expect((await run("MESSAGE e002(zag_unit_test) WITH 1.")).length).to.equal(1);
  });

  it("include, main program is a dependency", async () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zinc.prog.abap", "MESSAGE e000(zmissing)."));
    reg.addFile(new MemoryFile("zinc.prog.xml", "<SUBC>I</SUBC>"));
    reg.addDependency(new MemoryFile("zdep.prog.abap", "INCLUDE zinc."));
    await reg.parseAsync();
    const issues = new MessageExistsRule().initialize(reg).run(reg.getObject("PROG", "ZINC")!);
    expect(issues.length).to.equals(1);
  });

  it("class outside dependencies", async () => {
    const abap = `
CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    METHODS bar.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
  METHOD bar.
    MESSAGE e000(zmissing).
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("zcl_foo.clas.abap", abap));
    await reg.parseAsync();
    const issues = new MessageExistsRule().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equals(1);
  });

  it("class of a dependency, syntax is only run when its method bodies are parsed", async () => {
    for (const skip of [true, false]) {
      const conf = Config.getDefault().get();
      conf.global.skipDependencyProcedures = skip;
      const reg = new Registry(new Config(JSON.stringify(conf)));
      reg.addDependency(new MemoryFile("zcl_dep.clas.abap", "CLASS zcl_dep DEFINITION PUBLIC.\nENDCLASS."));
      await reg.parseAsync();
      new MessageExistsRule().initialize(reg);
      expect((reg.getFirstObject() as ABAPObject).syntaxResult === undefined).to.equal(skip);
    }
  });

});