import {expect} from "chai";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {Issue} from "../../src/issue";
import {DownportUnavailable} from "../../src/rules";
import {Config} from "../../src/config";
import {Version} from "../../src/version";
import {IFile} from "../../src";

async function run(files: IFile[], version = Version.v702): Promise<Issue[]> {
  const config = Config.getDefault(version);
  const reg = new Registry(config).addFiles(files);
  await reg.parseAsync();
  const rule = new DownportUnavailable().initialize(reg);
  const issues: Issue[] = [];
  for (const obj of reg.getObjects()) {
    issues.push(...rule.run(obj));
  }
  return issues;
}

const ddls = new MemoryFile("zi_travel.ddls.asddls", `define view entity ZI_TRAVEL as select from ztravel { key id }`);

describe("Rule: downport_unavailable", () => {

  it("plain 7.02 code, no finding", async () => {
    const issues = await run([new MemoryFile("zfoo.prog.abap", `DATA foo TYPE i.\nfoo = 2.`)]);
    expect(issues.length).to.equal(0);
  });

  it("code the downport lowers, no finding", async () => {
    const issues = await run([new MemoryFile("zfoo.prog.abap", `DATA(foo) = 2.\nDATA(bar) = |{ foo }|.`)]);
    expect(issues.length).to.equal(0);
  });

  it("object type DDLS", async () => {
    const issues = await run([ddls]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("object type DDLS");
  });

  it("object type BDEF", async () => {
    const issues = await run([new MemoryFile("zi_travel.bdef.asbdef", `managed implementation in class zbp_i_travel unique;
define behavior for ZI_TRAVEL { create; }`)]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("object type BDEF");
  });

  it("object type not in the list, no finding", async () => {
    const issues = await run([new MemoryFile("zfoo.prog.abap", `WRITE 'hello'.`)]);
    expect(issues.length).to.equal(0);
  });

  it("MODIFY ENTITIES", async () => {
    const abap = `MODIFY ENTITIES OF zi_travel
  ENTITY travel
  DELETE FROM VALUE #( ( id = '1' ) ).`;
    const issues = await run([new MemoryFile("zfoo.prog.abap", abap)]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("EML statement MODIFY ENTITIES");
  });

  it("COMMIT ENTITIES", async () => {
    const issues = await run([new MemoryFile("zfoo.prog.abap", `COMMIT ENTITIES.`)]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("EML statement COMMIT ENTITIES");
  });

  it("CONVERT KEY OF", async () => {
    const issues = await run([new MemoryFile("zfoo.prog.abap", `CONVERT KEY OF zi_root FROM pid TO key.`)]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("EML statement CONVERT KEY");
  });

  it("ROLLBACK ENTITIES", async () => {
    const issues = await run([new MemoryFile("zfoo.prog.abap", `ROLLBACK ENTITIES.`)]);
    expect(issues.length).to.equal(1);
  });

  it("an unknown statement that is no EML, no finding", async () => {
    const issues = await run([new MemoryFile("zfoo.prog.abap", `MODIFY something strange here.`)]);
    expect(issues.length).to.equal(0);
  });

  it("behavior pool, local class inheriting from cl_abap_behavior_handler", async () => {
    const main = `CLASS zbp_i_travel DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_travel.
ENDCLASS.
CLASS zbp_i_travel IMPLEMENTATION.
ENDCLASS.`;
    const locals = `CLASS lhc_travel DEFINITION INHERITING FROM cl_abap_behavior_handler.
ENDCLASS.
CLASS lhc_travel IMPLEMENTATION.
ENDCLASS.`;
    const issues = await run([
      new MemoryFile("zbp_i_travel.clas.abap", main),
      new MemoryFile("zbp_i_travel.clas.locals_imp.abap", locals),
    ]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("CL_ABAP_BEHAVIOR_HANDLER");
  });

  it("xco class", async () => {
    const abap = `DATA(lo_xlsx) = xco_cp_xlsx=>document->empty( ).`;
    const issues = await run([new MemoryFile("zfoo.prog.abap", abap)]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("XCO_CP_XLSX");
  });

  it("ABAP AI SDK", async () => {
    const abap = `DATA(lo_api) = cl_aic_islm_compl_api_factory=>get( ).`;
    const issues = await run([new MemoryFile("zfoo.prog.abap", abap)]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("CL_AIC_ISLM_COMPL_API_FACTORY");
  });

  it("object type SAPC, ABAP Push Channel", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SAPC" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await run([new MemoryFile("zapc.sapc.xml", xml)]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("object type SAPC");
  });

  it("a variable with the name of a class, in a dynamic call, no finding", async () => {
    const abap = `DATA xco_cp_abap TYPE c LENGTH 11.
DATA lo_obj TYPE REF TO object.
xco_cp_abap = 'XCO_CP_ABAP'.
CALL METHOD (xco_cp_abap)=>('CLASS') RECEIVING ro_class = lo_obj.`;
    const issues = await run([new MemoryFile("zfoo.prog.abap", abap)]);
    expect(issues.length).to.equal(0);
  });

  it("TYPE REF TO an xco interface", async () => {
    const abap = `DATA lo_doc TYPE REF TO if_xco_xlsx_wa_document.
DATA lo_cls TYPE REF TO xco_cp_abap_class.`;
    const issues = await run([new MemoryFile("zfoo.prog.abap", abap)]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("XCO_CP_ABAP_CLASS");
  });

  it("NEW of an apc class, in 7.40 syntax", async () => {
    const abap = `DATA(lo_ctx) = NEW cl_apc_wsp_ext_stateless_base( ).`;
    const issues = await run([new MemoryFile("zfoo.prog.abap", abap)]);
    expect(issues.length).to.equal(1);
  });

  it("a class name only in a comment or a literal, no finding", async () => {
    const abap = `* xco_cp_xlsx is not used
WRITE 'cl_abap_behavior_handler'.`;
    const issues = await run([new MemoryFile("zfoo.prog.abap", abap)]);
    expect(issues.length).to.equal(0);
  });

  it("configured classes replace the default", async () => {
    const config = Config.getDefault(Version.v702);
    const reg = new Registry(config).addFile(new MemoryFile("zfoo.prog.abap", `DATA foo TYPE REF TO cl_some_new_class.`));
    await reg.parseAsync();
    const rule = new DownportUnavailable();
    const conf = rule.getConfig();
    conf.classes = ["^cl_some_new_class$"];
    rule.setConfig(conf);
    rule.initialize(reg);
    const issues = rule.run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
  });

  it("a program that selects from a reported CDS view is reported too", async () => {
    const abap = `SELECT * FROM zi_travel INTO TABLE @DATA(lt_travel).`;
    const issues = await run([ddls, new MemoryFile("zfoo.prog.abap", abap)]);
    expect(issues.length).to.equal(2);
    const prog = issues.find(i => i.getFilename() === "zfoo.prog.abap");
    expect(prog?.getMessage()).to.include("uses DDLS ZI_TRAVEL");
  });

  it("transitive, a class that uses a class that uses EML", async () => {
    const zcl_a = `CLASS zcl_a DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_a IMPLEMENTATION.
  METHOD run.
    COMMIT ENTITIES.
  ENDMETHOD.
ENDCLASS.`;
    const zcl_b = `CLASS zcl_b DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_b IMPLEMENTATION.
  METHOD run.
    zcl_a=>run( ).
  ENDMETHOD.
ENDCLASS.`;
    const zcl_c = `CLASS zcl_c DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_c IMPLEMENTATION.
  METHOD run.
    zcl_b=>run( ).
  ENDMETHOD.
ENDCLASS.`;
    const zcl_d = `CLASS zcl_d DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_d IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await run([
      new MemoryFile("zcl_a.clas.abap", zcl_a),
      new MemoryFile("zcl_b.clas.abap", zcl_b),
      new MemoryFile("zcl_c.clas.abap", zcl_c),
      new MemoryFile("zcl_d.clas.abap", zcl_d),
    ]);
    expect(issues.map(i => i.getFilename()).sort()).to.deep.equal(["zcl_a.clas.abap", "zcl_b.clas.abap", "zcl_c.clas.abap"]);
    expect(issues.find(i => i.getFilename() === "zcl_c.clas.abap")?.getMessage()).to.include("uses CLAS ZCL_B");
  });

  it("a class used by a reported object is not reported", async () => {
    const zcl_util = `CLASS zcl_util DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_util IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`;
    const prog = `zcl_util=>run( ).
COMMIT ENTITIES.`;
    const issues = await run([
      new MemoryFile("zcl_util.clas.abap", zcl_util),
      new MemoryFile("zfoo.prog.abap", prog),
    ]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getFilename()).to.equal("zfoo.prog.abap");
  });

  it("dependencies are not reported", async () => {
    const config = Config.getDefault(Version.v702);
    const reg = new Registry(config);
    reg.addDependency(new MemoryFile("zi_dep.ddls.asddls", `define view entity ZI_DEP as select from zdep { key id }`));
    await reg.parseAsync();
    const rule = new DownportUnavailable().initialize(reg);
    let count = 0;
    for (const obj of reg.getObjects()) {
      count += rule.run(obj).length;
    }
    expect(count).to.equal(0);
  });

  it("v740sp02, no finding", async () => {
    const issues = await run([ddls, new MemoryFile("zfoo.prog.abap", `COMMIT ENTITIES.`)], Version.v740sp02);
    expect(issues.length).to.equal(0);
  });

  it("open-abap, no finding", async () => {
    const issues = await run([new MemoryFile("zfoo.prog.abap", `COMMIT ENTITIES.`)], Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("v700, reported", async () => {
    const issues = await run([new MemoryFile("zfoo.prog.abap", `COMMIT ENTITIES.`)], Version.v700);
    expect(issues.length).to.equal(1);
  });
});
