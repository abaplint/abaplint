import {expect} from "chai";
import * as memfs from "memfs";
import {Registry, MemoryFile} from "@abaplint/core";
import {Rename} from "../src/rename";

describe("Apply rename", () => {

  it("test 1", async () => {
    const intf = `INTERFACE zif_intf PUBLIC.
  TYPES: BEGIN of ty,
           sdfsdf TYPE i,
         END OF ty.
ENDINTERFACE.`;

    const clas = `CLASS zcl_clas DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS foo IMPORTING field TYPE zif_intf=>ty.
ENDCLASS.
CLASS zcl_clas IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.`;

    const file1 = new MemoryFile("zif_intf.intf.abap", intf);
    const file2 = new MemoryFile("zcl_clas.clas.abap", clas);
    const reg = new Registry().addFiles([file1, file2]).parse();

    const jsonFiles: any = {};
    jsonFiles[file1.getFilename()] = file1.getRaw();
    jsonFiles[file2.getFilename()] = file2.getRaw();

    const volume = memfs.Volume.fromJSON(jsonFiles);
    const mockFS = memfs.createFsFromVolume(volume);

    const config = reg.getConfig().get();
    config.rename = {"patterns": [{"type": "CLAS|INTF", "oldName": "zif_intf", "newName": "yif_sdfsdf"}]};

    new Rename(reg).run(config, "base", mockFS, true);

    const intfNew = mockFS.readFileSync("yif_sdfsdf.intf.abap").toString();
    expect(intfNew).to.include("INTERFACE yif_sdfsdf");
    const clasNew = mockFS.readFileSync(file2.getFilename()).toString();
    expect(clasNew).to.include("TYPE yif_sdfsdf=>");
  });

  it("lists all new names that are too long, and renames nothing", async () => {
    const clas = (name: string) => `CLASS ${name} DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
ENDCLASS.`;

    const file1 = new MemoryFile("zcl_short.clas.abap", clas("zcl_short"));
    const file2 = new MemoryFile("zcl_a_name_of_26_characters.clas.abap", clas("zcl_a_name_of_26_characters"));
    const file3 = new MemoryFile("zcl_b_name_of_26_characters.clas.abap", clas("zcl_b_name_of_26_characters"));
    const reg = new Registry().addFiles([file1, file2, file3]).parse();

    const jsonFiles: any = {};
    for (const f of [file1, file2, file3]) {
      jsonFiles[f.getFilename()] = f.getRaw();
    }
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    const config = reg.getConfig().get();
    config.rename = {"patterns": [{"type": "CLAS", "oldName": "^zcl_(.*)$", "newName": "zlonger_cl_$1"}]};

    let message = "";
    try {
      new Rename(reg).run(config, "base", mockFS, true);
    } catch (e) {
      message = (e as Error).message;
    }

    expect(message).to.include("Name not allowed, 2 new name(s) too long");
    expect(message).to.include("CLAS ZCL_A_NAME_OF_26_CHARACTERS -> zlonger_cl_A_NAME_OF_26_CHARACTERS, 34 characters, at most 30");
    expect(message).to.include("CLAS ZCL_B_NAME_OF_26_CHARACTERS -> zlonger_cl_B_NAME_OF_26_CHARACTERS, 34 characters, at most 30");
    expect(message).to.not.include("ZCL_SHORT");
    expect(reg.getObject("CLAS", "ZCL_SHORT")).to.not.equal(undefined);
    expect(mockFS.existsSync("zcl_short.clas.abap")).to.equal(true);
  });

  it("only rename with the first match", async () => {
    const intf = `INTERFACE zif_intf PUBLIC.
  TYPES: BEGIN of ty,
           sdfsdf TYPE i,
         END OF ty.
ENDINTERFACE.`;

    const file1 = new MemoryFile("zif_intf.intf.abap", intf);
    const reg = new Registry().addFiles([file1]).parse();

    const jsonFiles: any = {};
    jsonFiles[file1.getFilename()] = file1.getRaw();

    const volume = memfs.Volume.fromJSON(jsonFiles);
    const mockFS = memfs.createFsFromVolume(volume);

    const config = reg.getConfig().get();
    config.rename = {"patterns": [
      {"type": "INTF", "oldName": "zif_intf", "newName": "yif_sdfsdf1"},
      {"type": "INTF", "oldName": "zif_intf", "newName": "yif_sdfsdf2"},
    ]};

    new Rename(reg).run(config, "base", mockFS, true);

    const intfNew = mockFS.readFileSync("yif_sdfsdf1.intf.abap").toString();
    expect(intfNew).to.include("INTERFACE yif_sdfsdf1");
  });

  it("renames class, icf service and handler inside the icf service", async () => {
    const clas = `CLASS zcl_handler DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
ENDCLASS.
CLASS zcl_handler IMPLEMENTATION.
ENDCLASS.`;

    const sicf = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SICF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <URL>/sap/example/z_svc/</URL>
   <ICFSERVICE>
    <ICF_NAME>Z_SVC</ICF_NAME>
    <ORIG_NAME>z_svc</ORIG_NAME>
   </ICFSERVICE>
   <ICFHANDLER_TABLE>
    <ICFHANDLER>
     <ICF_NAME>Z_SVC</ICF_NAME>
     <ICFORDER>01</ICFORDER>
     <ICFTYP>A</ICFTYP>
     <ICFHANDLER>ZCL_HANDLER</ICFHANDLER>
    </ICFHANDLER>
   </ICFHANDLER_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const fileClass = new MemoryFile("zcl_handler.clas.abap", clas);
    const fileSicf = new MemoryFile("z_svc 9def6c78d0beedf8d5b04ba6c.sicf.xml", sicf);
    const reg = new Registry().addFiles([fileClass, fileSicf]).parse();

    const jsonFiles: any = {};
    jsonFiles[fileClass.getFilename()] = fileClass.getRaw();
    jsonFiles[fileSicf.getFilename()] = fileSicf.getRaw();

    const volume = memfs.Volume.fromJSON(jsonFiles);
    const mockFS = memfs.createFsFromVolume(volume);

    const config = reg.getConfig().get();
    config.rename = {"patterns": [
      {"type": "CLAS", "oldName": "zcl_handler", "newName": "zcl_handler_new"},
      {"type": "SICF", "oldName": "z_svc", "newName": "z_new"},
    ]};

    new Rename(reg).run(config, "base", mockFS, true);

    // class file renamed and content updated
    const classNew = mockFS.readFileSync("zcl_handler_new.clas.abap").toString();
    expect(classNew).to.include("CLASS zcl_handler_new");

    // sicf file renamed in the abapGit layout (name padded to 15, SHA1 of the new URL) and content updated
    const sicfNew = mockFS.readFileSync("z_new          d527693c9f65bf9bdfa9c2675.sicf.xml").toString();
    expect(sicfNew).to.include("<URL>/sap/example/z_new/</URL>");
    expect(sicfNew).to.include("<ICF_NAME>Z_NEW</ICF_NAME>");
    expect(sicfNew).to.include("<ORIG_NAME>z_new</ORIG_NAME>");
    expect(sicfNew).to.include("<ICFHANDLER>ZCL_HANDLER_NEW</ICFHANDLER>");
  });

  it("renames names in literals, with the option", async () => {
    const clas = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
ENDCLASS.`;
    const prog = `REPORT zprog.
DATA ref TYPE REF TO object.
CREATE OBJECT ref TYPE ('ZCL_FOO').`;

    for (const literals of [true, false]) {
      const fileClass = new MemoryFile("zcl_foo.clas.abap", clas);
      const fileProg = new MemoryFile("zprog.prog.abap", prog);
      const reg = new Registry().addFiles([fileClass, fileProg]).parse();

      const jsonFiles: any = {};
      jsonFiles[fileClass.getFilename()] = fileClass.getRaw();
      jsonFiles[fileProg.getFilename()] = fileProg.getRaw();
      const volume = memfs.Volume.fromJSON(jsonFiles);
      const mockFS = memfs.createFsFromVolume(volume);

      const config = reg.getConfig().get();
      config.rename = {literals, "patterns": [
        {"type": "CLAS", "oldName": "zcl_foo", "newName": "zcl_bar"},
      ]};

      new Rename(reg).run(config, "base", mockFS, true);

      expect(mockFS.readFileSync("zcl_bar.clas.abap").toString()).to.include("CLASS zcl_bar");
      const progNew = mockFS.readFileSync("zprog.prog.abap").toString();
      expect(progNew).to.include(literals ? "TYPE ('ZCL_BAR')" : "TYPE ('ZCL_FOO')");
    }
  });

  it("renames an icf service into a namespace and writes the node of the namespace", async () => {
    const sicf = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SICF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <URL>/sap/example/z_svc/</URL>
   <ICFSERVICE>
    <ICF_NAME>Z_SVC</ICF_NAME>
    <ORIG_NAME>z_svc</ORIG_NAME>
   </ICFSERVICE>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const fileSicf = new MemoryFile("z_svc 9def6c78d0beedf8d5b04ba6c.sicf.xml", sicf);
    const reg = new Registry().addFiles([fileSicf]).parse();

    const jsonFiles: any = {};
    jsonFiles[fileSicf.getFilename()] = fileSicf.getRaw();
    const volume = memfs.Volume.fromJSON(jsonFiles);
    const mockFS = memfs.createFsFromVolume(volume);

    const config = reg.getConfig().get();
    config.rename = {"patterns": [
      {"type": "SICF", "oldName": "z_svc", "newName": "/ns/svc"},
    ]};

    new Rename(reg).run(config, "base", mockFS, true);

    const leaf = mockFS.readFileSync("svc            d71182a42960257ab8a339e23.sicf.xml").toString();
    expect(leaf).to.include("<URL>/sap/example/ns/svc/</URL>");
    expect(leaf).to.include("<ICF_NAME>SVC</ICF_NAME>");

    const parent = mockFS.readFileSync("ns             df82fa4386c4f47fd34f8cabb.sicf.xml").toString();
    expect(parent).to.include("<URL>/sap/example/ns/</URL>");
    expect(parent).to.include("<ICF_NAME>NS</ICF_NAME>");
  });

  it("renames a bsp application into a namespace, the pages keep their names", async () => {
    const wapa = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_WAPA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <ATTRIBUTES>
    <APPLNAME>ZFOO</APPLNAME>
    <APPLEXT>ZFOO</APPLEXT>
   </ATTRIBUTES>
   <PAGES>
    <item>
     <ATTRIBUTES>
      <APPLNAME>ZFOO</APPLNAME>
      <PAGEKEY>ZFOO/LIB.JS</PAGEKEY>
      <PAGENAME>zfoo/Lib.js</PAGENAME>
     </ATTRIBUTES>
    </item>
   </PAGES>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const fileXml = new MemoryFile("zfoo.wapa.xml", wapa);
    const filePage = new MemoryFile("zfoo.wapa.zfoo_-lib.js", "// lib");
    const reg = new Registry().addFiles([fileXml, filePage]).parse();

    const jsonFiles: any = {};
    jsonFiles[fileXml.getFilename()] = fileXml.getRaw();
    jsonFiles[filePage.getFilename()] = filePage.getRaw();
    const volume = memfs.Volume.fromJSON(jsonFiles);
    const mockFS = memfs.createFsFromVolume(volume);

    const config = reg.getConfig().get();
    config.rename = {"patterns": [
      {"type": "WAPA", "oldName": "zfoo", "newName": "/ns/bar"},
    ]};

    new Rename(reg).run(config, "base", mockFS, true);

    const xmlNew = mockFS.readFileSync("#ns#bar.wapa.xml").toString();
    expect(xmlNew).to.include("<APPLNAME>/NS/BAR</APPLNAME>");
    expect(xmlNew).to.include("<PAGENAME>zfoo/Lib.js</PAGENAME>");
    expect(mockFS.readFileSync("#ns#bar.wapa.zfoo_-lib.js").toString()).to.equal("// lib");
    expect(mockFS.existsSync("zfoo.wapa.xml")).to.equal(false);
  });

  it("renames the url of an icf service in the pages of a bsp, with the option", async () => {
    const sicf = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SICF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <URL>/sap/example/z_svc/</URL>
   <ICFSERVICE>
    <ICF_NAME>Z_SVC</ICF_NAME>
    <ORIG_NAME>z_svc</ORIG_NAME>
   </ICFSERVICE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const wapa = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_WAPA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <ATTRIBUTES>
    <APPLNAME>ZAPP</APPLNAME>
    <APPLEXT>ZAPP</APPLEXT>
   </ATTRIBUTES>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const manifest = `{"uri": "/sap/example/z_svc"}`;

    for (const urls of [true, false]) {
      const fileSicf = new MemoryFile("z_svc 9def6c78d0beedf8d5b04ba6c.sicf.xml", sicf);
      const fileWapa = new MemoryFile("zapp.wapa.xml", wapa);
      const filePage = new MemoryFile("zapp.wapa.manifest.json", manifest);
      const reg = new Registry().addFiles([fileSicf, fileWapa, filePage]).parse();

      const jsonFiles: any = {};
      for (const f of [fileSicf, fileWapa, filePage]) {
        jsonFiles[f.getFilename()] = f.getRaw();
      }
      const volume = memfs.Volume.fromJSON(jsonFiles);
      const mockFS = memfs.createFsFromVolume(volume);

      const config = reg.getConfig().get();
      config.rename = {urls, "patterns": [
        {"type": "SICF", "oldName": "z_svc", "newName": "/ns/svc"},
      ]};

      new Rename(reg).run(config, "base", mockFS, true);

      const pageNew = mockFS.readFileSync("zapp.wapa.manifest.json").toString();
      expect(pageNew).to.equal(urls ? `{"uri": "/sap/example/ns/svc"}` : manifest);
    }
  });

  it("renames interface referenced in DEFAULT value", async () => {
    const intf = `INTERFACE zif_abapgit_definitions PUBLIC.
  TYPES ty TYPE i.
  CONSTANTS c_value TYPE i VALUE 1.
ENDINTERFACE.`;

    const clas = `CLASS zcl_example DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS create
      IMPORTING
        iv_sci_result  TYPE zif_abapgit_definitions=>ty DEFAULT zif_abapgit_definitions=>c_value.
ENDCLASS.
CLASS zcl_example IMPLEMENTATION.
  METHOD create.
  ENDMETHOD.
ENDCLASS.`;

    const file1 = new MemoryFile("zif_abapgit_definitions.intf.abap", intf);
    const file2 = new MemoryFile("zcl_example.clas.abap", clas);
    const reg = new Registry().addFiles([file1, file2]).parse();

    const jsonFiles: any = {};
    jsonFiles[file1.getFilename()] = file1.getRaw();
    jsonFiles[file2.getFilename()] = file2.getRaw();

    const volume = memfs.Volume.fromJSON(jsonFiles);
    const mockFS = memfs.createFsFromVolume(volume);

    const config = reg.getConfig().get();
    config.rename = {"patterns": [{"type": "INTF", "oldName": "zif_abapgit_definitions", "newName": "yif_definitions"}]};

    new Rename(reg).run(config, "base", mockFS, true);

    const intfNew = mockFS.readFileSync("yif_definitions.intf.abap").toString();
    expect(intfNew).to.include("INTERFACE yif_definitions");

    const clasNew = mockFS.readFileSync(file2.getFilename()).toString();
    expect(clasNew).to.include("TYPE yif_definitions=>ty");
    expect(clasNew).to.include("DEFAULT yif_definitions=>c_value");
    expect(clasNew).to.include("CLASS-METHODS create");
  });

  it("renames top interface with method, enclosed interface, and implementing class", async () => {
    const top = `INTERFACE zif_top PUBLIC.
  METHODS do_something.
ENDINTERFACE.`;

    const wrapper = `INTERFACE zif_wrapper PUBLIC.
  INTERFACES zif_top.
ENDINTERFACE.`;

    const sup = `CLASS zcl_super DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_top.
ENDCLASS.

CLASS zcl_super IMPLEMENTATION.
ENDCLASS.`;

    const clas = `CLASS zcl_impl DEFINITION PUBLIC FINAL CREATE PUBLIC INHERITING FROM zcl_super.
  PUBLIC SECTION.
    INTERFACES zif_wrapper.
ENDCLASS.

CLASS zcl_impl IMPLEMENTATION.
  METHOD zif_top~do_something.
    rv_result = iv_value.
  ENDMETHOD.
ENDCLASS.`;

    const file1 = new MemoryFile("zif_top.intf.abap", top);
    const file2 = new MemoryFile("zif_wrapper.intf.abap", wrapper);
    const file3 = new MemoryFile("zcl_impl.clas.abap", clas);
    const file4 = new MemoryFile("zcl_super.clas.abap", sup);
    const reg = new Registry().addFiles([file1, file2, file3, file4]).parse();

    const jsonFiles: any = {};
    jsonFiles[file1.getFilename()] = file1.getRaw();
    jsonFiles[file2.getFilename()] = file2.getRaw();
    jsonFiles[file3.getFilename()] = file3.getRaw();
    jsonFiles[file4.getFilename()] = file4.getRaw();

    const volume = memfs.Volume.fromJSON(jsonFiles);
    const mockFS = memfs.createFsFromVolume(volume);

    const config = reg.getConfig().get();
    config.rename = {"patterns": [{"type": "INTF", "oldName": "zif_top", "newName": "ZIF_AA"}]};

    new Rename(reg).run(config, "base", mockFS, true);

    // class references updated
    const clasNew = mockFS.readFileSync(file3.getFilename()).toString();
    expect(clasNew).to.include("METHOD zif_aa~do_something");
  });

  it("output folder, the drive letter of the base differs in case from the filenames", async () => {
    const intf = `INTERFACE zif_intf PUBLIC.
ENDINTERFACE.`;
    // on Windows, path.resolve(base) and the loaded filenames can differ in the case of the drive letter
    const windows = process.platform === "win32";
    const root = windows ? "C:/abaplint_rename_output_test" : "/abaplint_rename_output_test";
    const base = windows ? "c:/abaplint_rename_output_test" : root;

    const file1 = new MemoryFile(root + "/src/zif_intf.intf.abap", intf);
    const reg = new Registry().addFiles([file1]).parse();

    const jsonFiles: any = {};
    jsonFiles[file1.getFilename()] = file1.getRaw();
    const volume = memfs.Volume.fromJSON(jsonFiles);
    const mockFS = memfs.createFsFromVolume(volume);

    const config = reg.getConfig().get();
    config.rename = {"output": "out", "patterns": [{"type": "INTF", "oldName": "zif_intf", "newName": "yif_intf"}]};

    new Rename(reg).run(config, base, mockFS, true);

    // memfs drops the drive letter
    const normalize = (f: string) => f.replace(/\\/g, "/").replace(/^[A-Za-z]:/, "").toLowerCase();
    const written = Object.keys(volume.toJSON()).map(normalize).sort();
    expect(written).to.deep.equal([
      normalize(root + "/out/src/yif_intf.intf.abap"),
      normalize(root + "/src/zif_intf.intf.abap"),
    ]);
  });

  it("output folder, configuration in a sub folder, the files are above it", async () => {
    const intf = `INTERFACE zif_intf PUBLIC.
ENDINTERFACE.`;
    // like abaplint.json in cfg/lint with global.files = "/../../src/**/*.*"
    const root = process.platform === "win32" ? "C:/abaplint_rename_above_test" : "/abaplint_rename_above_test";
    const base = root + "/cfg/lint";

    const file1 = new MemoryFile(root + "/src/sub/zif_intf.intf.abap", intf);
    const reg = new Registry().addFiles([file1]).parse();

    const jsonFiles: any = {};
    jsonFiles[file1.getFilename()] = file1.getRaw();
    const volume = memfs.Volume.fromJSON(jsonFiles);
    const mockFS = memfs.createFsFromVolume(volume);

    const config = reg.getConfig().get();
    config.rename = {"output": "out", "patterns": [{"type": "INTF", "oldName": "zif_intf", "newName": "yif_intf"}]};

    new Rename(reg).run(config, base, mockFS, true);

    // memfs drops the drive letter
    const normalize = (f: string) => f.replace(/\\/g, "/").replace(/^[A-Za-z]:/, "").toLowerCase();
    const written = Object.keys(volume.toJSON()).map(normalize).sort();
    // not root + "/src/sub/yif_intf.intf.abap", which is outside the output folder
    expect(written).to.deep.equal([
      normalize(root + "/cfg/lint/out/src/sub/yif_intf.intf.abap"),
      normalize(root + "/src/sub/zif_intf.intf.abap"),
    ]);
  });

  it("FUNC, the function modules of a group are offered to the patterns", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>foo</AREAT>
   <INCLUDES>
    <SOBJ_NAME>LZFOOTOP</SOBJ_NAME>
    <SOBJ_NAME>SAPLZFOO</SOBJ_NAME>
   </INCLUDES>
   <FUNCTIONS>
    <item>
     <FUNCNAME>Z_FOO_GET</FUNCNAME>
     <SHORT_TEXT>get</SHORT_TEXT>
    </item>
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const files = [
      new MemoryFile("zfoo.fugr.xml", xml),
      new MemoryFile("zfoo.fugr.saplzfoo.abap", "INCLUDE lzfootop."),
      new MemoryFile("zfoo.fugr.lzfootop.abap", "FUNCTION-POOL zfoo."),
      new MemoryFile("zfoo.fugr.z_foo_get.abap", "FUNCTION z_foo_get.\nENDFUNCTION."),
      new MemoryFile("zfoo_report.prog.abap", "REPORT zfoo_report.\nCALL FUNCTION 'Z_FOO_GET'."),
    ];
    const reg = new Registry().addFiles(files).parse();
    const jsonFiles: any = {};
    for (const f of files) {
      jsonFiles[f.getFilename()] = f.getRaw();
    }
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    const config = reg.getConfig().get();
    config.rename = {"patterns": [
      {"type": "FUGR", "oldName": "^zfoo$", "newName": "zbar"},
      {"type": "FUNC", "oldName": "^z_foo_(.*)$", "newName": "z_bar_$1"},
    ]};

    new Rename(reg).run(config, "base", mockFS, true);

    expect(mockFS.readFileSync("zbar.fugr.xml").toString()).to.include("<FUNCNAME>Z_BAR_GET</FUNCNAME>");
    expect(mockFS.readFileSync("zbar.fugr.z_bar_get.abap").toString()).to.include("FUNCTION z_bar_get.");
    expect(mockFS.readFileSync("zbar.fugr.lzbartop.abap").toString()).to.include("FUNCTION-POOL zbar.");
    expect(mockFS.readFileSync("zfoo_report.prog.abap").toString()).to.include("CALL FUNCTION 'Z_BAR_GET'.");
    expect(mockFS.existsSync("zfoo.fugr.z_foo_get.abap")).to.equal(false);
  });

  it("names: a listed object gets its own name, the others follow the patterns", async () => {
    const clas = (name: string, body: string) => `CLASS ${name} DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
  METHOD run.${body}
  ENDMETHOD.
ENDCLASS.`;

    const file1 = new MemoryFile("zcl_a_name_of_26_characters.clas.abap", clas("zcl_a_name_of_26_characters", ""));
    const file2 = new MemoryFile("zcl_short.clas.abap", clas("zcl_short", `
    NEW zcl_a_name_of_26_characters( )->run( ).`));
    const reg = new Registry().addFiles([file1, file2]).parse();

    const jsonFiles: any = {};
    for (const f of [file1, file2]) {
      jsonFiles[f.getFilename()] = f.getRaw();
    }
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    const config = reg.getConfig().get();
    config.rename = {
      "names": [{"type": "clas", "oldName": "ZCL_A_NAME_OF_26_CHARACTERS", "newName": "zlonger_cl_a_name_26"}],
      "patterns": [{"type": "CLAS", "oldName": "^zcl_(.*)$", "newName": "zlonger_cl_$1"}],
    };

    new Rename(reg).run(config, "base", mockFS, true);

    expect(mockFS.existsSync("zlonger_cl_a_name_26.clas.abap")).to.equal(true);
    expect(mockFS.readFileSync("zlonger_cl_a_name_26.clas.abap").toString()).to.include("CLASS zlonger_cl_a_name_26 DEFINITION");
    const caller = mockFS.readFileSync("zlonger_cl_short.clas.abap").toString();
    expect(caller).to.include("CLASS zlonger_cl_short DEFINITION");
    expect(caller).to.include("NEW zlonger_cl_a_name_26( )->run( ).");
  });

  it("names: the length limit holds for a listed name too", async () => {
    const file1 = new MemoryFile("zcl_short.clas.abap", `CLASS zcl_short DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS zcl_short IMPLEMENTATION.
ENDCLASS.`);
    const reg = new Registry().addFiles([file1]).parse();
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON({[file1.getFilename()]: file1.getRaw()}));

    const config = reg.getConfig().get();
    config.rename = {
      "names": [{"type": "CLAS", "oldName": "zcl_short", "newName": "zcl_a_name_of_31_characters_xxx"}],
      "patterns": [],
    };

    let message = "";
    try {
      new Rename(reg).run(config, "base", mockFS, true);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).to.include("CLAS ZCL_SHORT -> zcl_a_name_of_31_characters_xxx, 31 characters, at most 30");
    expect(mockFS.existsSync("zcl_short.clas.abap")).to.equal(true);
  });

  it("names: a function module gets its own name", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>foo</AREAT>
   <INCLUDES>
    <SOBJ_NAME>LZFOOTOP</SOBJ_NAME>
    <SOBJ_NAME>SAPLZFOO</SOBJ_NAME>
   </INCLUDES>
   <FUNCTIONS>
    <item>
     <FUNCNAME>Z_FOO_GET</FUNCNAME>
     <SHORT_TEXT>get</SHORT_TEXT>
    </item>
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const files = [
      new MemoryFile("zfoo.fugr.xml", xml),
      new MemoryFile("zfoo.fugr.saplzfoo.abap", "INCLUDE lzfootop."),
      new MemoryFile("zfoo.fugr.lzfootop.abap", "FUNCTION-POOL zfoo."),
      new MemoryFile("zfoo.fugr.z_foo_get.abap", "FUNCTION z_foo_get.\nENDFUNCTION."),
      new MemoryFile("zfoo_report.prog.abap", "REPORT zfoo_report.\nCALL FUNCTION 'Z_FOO_GET'."),
    ];
    const reg = new Registry().addFiles(files).parse();
    const jsonFiles: any = {};
    for (const f of files) {
      jsonFiles[f.getFilename()] = f.getRaw();
    }
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    const config = reg.getConfig().get();
    config.rename = {
      "names": [{"type": "FUNC", "oldName": "z_foo_get", "newName": "z_read"}],
      "patterns": [
        {"type": "FUGR", "oldName": "^zfoo$", "newName": "zbar"},
        {"type": "FUNC", "oldName": "^z_foo_(.*)$", "newName": "z_bar_$1"},
      ]};

    new Rename(reg).run(config, "base", mockFS, true);

    expect(mockFS.readFileSync("zbar.fugr.xml").toString()).to.include("<FUNCNAME>Z_READ</FUNCNAME>");
    expect(mockFS.readFileSync("zbar.fugr.z_read.abap").toString()).to.include("FUNCTION z_read.");
    expect(mockFS.readFileSync("zfoo_report.prog.abap").toString()).to.include("CALL FUNCTION 'Z_READ'.");
  });

  it("a data definition and the behavior definition of the same name, both matched by a pattern", async () => {
    const files = [
      new MemoryFile("zi_ticket.ddls.asddls", "define root view entity ZI_TICKET as select from ztticket\n{\n  key id\n}"),
      new MemoryFile("zi_ticket.bdef.asbdef", "managed implementation in class zbp_i_ticket unique;\ndefine behavior for ZI_TICKET\n{\n  create;\n}"),
      new MemoryFile("zprog_eml.prog.abap", "REPORT zprog_eml.\nCOMMIT ENTITIES RESPONSE OF zi_ticket FAILED DATA(failed) REPORTED DATA(reported)."),
    ];
    const reg = new Registry().addFiles(files).parse();
    const jsonFiles: any = {};
    for (const f of files) {
      jsonFiles[f.getFilename()] = f.getRaw();
    }
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    const config = reg.getConfig().get();
    config.rename = {"patterns": [{"type": "DDLS|BDEF", "oldName": "^zi_ticket$", "newName": "zi_case"}]};

    new Rename(reg).run(config, "base", mockFS, true);

    expect(mockFS.readFileSync("zi_case.ddls.asddls").toString()).to.include("define root view entity ZI_CASE");
    expect(mockFS.readFileSync("zi_case.bdef.asbdef").toString()).to.include("define behavior for ZI_CASE");
    expect(mockFS.readFileSync("zprog_eml.prog.abap").toString()).to.include("COMMIT ENTITIES RESPONSE OF zi_case FAILED");
    expect(mockFS.existsSync("zi_ticket.bdef.asbdef")).to.equal(false);
  });


  describe("dependencies", () => {
    const dep = `CLASS zcl_dep DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_dep IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`;
    const own = `CLASS zcl_own DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS zcl_own IMPLEMENTATION.
  METHOD run.
    zcl_dep=>run( ).
  ENDMETHOD.
ENDCLASS.`;
    const other = `CLASS zcl_other_dep DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_other_dep IMPLEMENTATION.
  METHOD run.
    zcl_dep=>run( ).
  ENDMETHOD.
ENDCLASS.`;

    const root = process.platform === "win32" ? "C:/abaplint_rename_dep_test" : "/abaplint_rename_dep_test";

    function setup(dependencies: boolean | undefined, output?: string) {
      const ownFile = new MemoryFile(root + "/src/zcl_own.clas.abap", own);
      const depFile = new MemoryFile(root + "/deps/zcl_dep.clas.abap", dep);
      const otherFile = new MemoryFile(root + "/deps/zcl_other_dep.clas.abap", other);
      const reg = new Registry().addFile(ownFile).addDependencies([depFile, otherFile]).parse();
      const jsonFiles: any = {};
      for (const f of [ownFile, depFile, otherFile]) {
        jsonFiles[f.getFilename()] = f.getRaw();
      }
      const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));
      const config = reg.getConfig().get();
      config.rename = {
        patterns: [{type: "CLAS", oldName: "^zcl_dep$", newName: "ycl_dep"}, {type: "CLAS", oldName: "^zcl_own$", newName: "ycl_own"}],
        dependencies,
        output,
      };
      new Rename(reg).run(config, root, mockFS, true);
      return {reg, mockFS};
    }

    it("by default an object of a dependency is not renamed, nor the references to it", async () => {
      const {mockFS} = setup(undefined);
      const ownNew = mockFS.readFileSync(root + "/src/ycl_own.clas.abap").toString();
      expect(ownNew).to.include("CLASS ycl_own DEFINITION");
      expect(ownNew).to.include("zcl_dep=>run( ).");
      expect(mockFS.readFileSync(root + "/deps/zcl_dep.clas.abap").toString()).to.equal(dep);
    });

    it("dependencies, the references in the own files follow, the files of the dependencies stay", async () => {
      const {reg, mockFS} = setup(true);
      const ownNew = mockFS.readFileSync(root + "/src/ycl_own.clas.abap").toString();
      expect(ownNew).to.include("CLASS ycl_own DEFINITION");
      expect(ownNew).to.include("ycl_dep=>run( ).");
      expect(mockFS.existsSync(root + "/src/zcl_own.clas.abap")).to.equal(false);
      expect(mockFS.readFileSync(root + "/deps/zcl_dep.clas.abap").toString()).to.equal(dep);
      expect(mockFS.readFileSync(root + "/deps/zcl_other_dep.clas.abap").toString()).to.equal(other);
      expect(mockFS.existsSync(root + "/deps/ycl_dep.clas.abap")).to.equal(false);
      // in the registry the renamed object is still a dependency
      const renamed = reg.getObject("CLAS", "YCL_DEP");
      expect(renamed).to.not.equal(undefined);
      expect(reg.isDependency(renamed!)).to.equal(true);
    });

    it("dependencies, an output folder holds the own files only", async () => {
      const {mockFS} = setup(true, "out");
      expect(mockFS.readFileSync(root + "/out/src/ycl_own.clas.abap").toString()).to.include("ycl_dep=>run( ).");
      expect(mockFS.existsSync(root + "/out/deps")).to.equal(false);
    });

    it("dependencies, an object of a dependency that matches no pattern stays", async () => {
      const {reg} = setup(true);
      const kept = reg.getObject("CLAS", "ZCL_OTHER_DEP");
      expect(kept).to.not.equal(undefined);
      expect(reg.isDependency(kept!)).to.equal(true);
    });
  });

  it("SMIM, the patterns match the file name of a MIME object, the GUID stays", async () => {
    const guid = "027c66aaa6591edfa9bb6b42f39e45dd";
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SMIM" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <URL>/SAP/PUBLIC/BC/ABAP/mime_demo/zdemo_sound.mp3</URL>
   <CLASS>M_APP_L</CLASS>
   <EXTRA>
    <FILE_NAME>zdemo_sound.mp3</FILE_NAME>
   </EXTRA>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const prog = `REPORT zdemo_prog.
DATA(url) = \`/SAP/PUBLIC/BC/ABAP/mime_demo/zdemo_sound.mp3\`.`;
    const files = [
      new MemoryFile(guid + ".smim.xml", xml),
      new MemoryFile(guid + ".smim.zdemo_sound.mp3", "data"),
      new MemoryFile("zdemo_prog.prog.abap", prog),
    ];
    const reg = new Registry().addFiles(files).parse();
    const jsonFiles: any = {};
    for (const f of files) {
      jsonFiles[f.getFilename()] = f.getRaw();
    }
    const mockFS = memfs.createFsFromVolume(memfs.Volume.fromJSON(jsonFiles));

    const config = reg.getConfig().get();
    config.rename = {"patterns": [{"type": ".*", "oldName": "^zdemo_(.*)", "newName": "zcase_$1"}]};
    new Rename(reg).run(config, "base", mockFS, true);

    expect(mockFS.existsSync(guid + ".smim.zdemo_sound.mp3")).to.equal(false);
    expect(mockFS.readFileSync(guid + ".smim.zcase_sound.mp3").toString()).to.equal("data");
    const newXML = mockFS.readFileSync(guid + ".smim.xml").toString();
    expect(newXML).to.include("<URL>/SAP/PUBLIC/BC/ABAP/mime_demo/zcase_sound.mp3</URL>");
    expect(newXML).to.include("<FILE_NAME>zcase_sound.mp3</FILE_NAME>");
    expect(mockFS.readFileSync("zcase_prog.prog.abap").toString()).to.include("mime_demo/zcase_sound.mp3`");
  });

});
