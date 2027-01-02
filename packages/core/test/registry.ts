import {Registry} from "../src/registry";
import {expect} from "chai";
import {getABAPObjects} from "./get_abap";
import {ABAPObject} from "../src/objects/_abap_object";
import {Version} from "../src/version";
import {Config} from "../src/config";
import {MemoryFile} from "../src/files/memory_file";
import {Class, DataElement} from "../src/objects";
import * as Objects from "../src/objects";
import {AttributeLevel, Duration, RiskLevel} from "../src/abap/4_file_information/_abap_file_information";
import {Visibility} from "../src/abap/4_file_information/visibility";
import {SyntaxLogic} from "../src/abap/5_syntax/syntax";
import {Write} from "../src/abap/2_statements/statements";
import {LanguageServer} from "../src/lsp/language_server";
import {LSPUtils} from "../src/lsp/_lsp_utils";
import {IRegistry} from "../src/_iregistry";
import {FindGlobalDefinitions} from "../src/abap/5_syntax/global_definitions/find_global_definitions";

describe("Registry", () => {

  it("Parse ABAP file", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "IF moo = boo. ENDIF.");
    const reg = new Registry().addFile(file);
    await reg.parseAsync();
    const abap = getABAPObjects(reg)[0].getABAPFiles();
    expect(abap.length).to.equal(1);
    expect(abap[0].getStatements().length).to.equal(2);
    expect(abap[0].getStructure()).to.not.equal(undefined);
  });

  it("Parse standalone INCL_OK pragma, should not crash", async () => {
    const abap = `*&---------------------------------------------------------------------*
*&  Include           ZSAMPLE
##INCL_OK`;
    const file = new MemoryFile("zsample.prog.abap", abap);
    const reg = new Registry().addFile(file);
    await reg.parseAsync();
    reg.findIssues();
  });

  it("Parse PROG without main", async () => {
    const file = new MemoryFile("zfoobar.prog.xml", "<foo></foo>");
    const reg = new Registry().addFile(file);
    await reg.parseAsync();
    expect(reg).to.not.equal(undefined);
  });

  it("Add README.md, should skip", async () => {
    const file = new MemoryFile("README.md", "<foo></foo>");
    const reg = new Registry().addFile(file);
    await reg.parseAsync();
    expect(reg).to.not.equal(undefined);
    expect(reg.findIssues().length).to.equal(0);
  });

  it("Add and update file", async () => {
    const first = new MemoryFile("zfoobar.prog.abap", "first");
    const reg = new Registry().addFile(first);
    await reg.parseAsync();
    expect(getABAPObjects(reg)[0].getABAPFiles().length).to.equal(1);
    expect(reg.getObjectCount().normal).to.equal(1);

    const updated = new MemoryFile("zfoobar.prog.abap", "updated");
    reg.updateFile(updated);
    await reg.parseAsync();
    expect(getABAPObjects(reg)[0].getABAPFiles().length).to.equal(1);
    expect(reg.getObjectCount().normal).to.equal(1);

    expect(getABAPObjects(reg)[0].getABAPFiles()[0].getRaw()).to.equal("updated");
  });

  it("filename with namespace", async () => {
    const reg = new Registry().addFile(new MemoryFile("#namesp#cl_foobar.clas.abap", "parser error"));
    expect(reg.getObjectCount().normal).to.equal(1);
    expect(reg.getFirstObject()!.getType()).to.equal("CLAS");
    expect(reg.getObject("CLAS", "/namesp/cl_foobar")).to.not.equal(undefined);
  });

  it("foo.bar.", async () => {
    const reg = new Registry().addFile(new MemoryFile("foo.bar.", "something"));
    expect(reg.getObjectCount().normal).to.equal(1);
    expect(reg.getFirstObject()!.getType()).to.equal("BAR");
  });

  it("filename with namespace, url encoded", async () => {
    const reg = new Registry().addFile(new MemoryFile("%23namesp%23cl_foobar.clas.abap", "parser error"));
    expect(reg.getObjectCount().normal).to.equal(1);
    expect(reg.getFirstObject()!.getType()).to.equal("CLAS");
    expect(reg.getObject("CLAS", "/namesp/cl_foobar")).to.not.equal(undefined);
  });

  it("filename with namespace, url encoded, with folder", async () => {
    const reg = new Registry().addFile(new MemoryFile("/src/%23namesp%23cl_foobar.clas.abap", "parser error"));
    expect(reg.getObjectCount().normal).to.equal(1);
    expect(reg.getFirstObject()!.getType()).to.equal("CLAS");
    expect(reg.getObject("CLAS", "/namesp/cl_foobar")).to.not.equal(undefined);
  });

  it("URL encoded namespaced class resolves main file before test include", async () => {
    const test = new MemoryFile(
      "file:///src/%23namesp%23cl_foobar.clas.testclasses.abap",
      "CLASS ltc_test DEFINITION FOR TESTING. ENDCLASS.");
    const main = new MemoryFile(
      "file:///src/%23namesp%23cl_foobar.clas.abap",
      "CLASS /namesp/cl_foobar DEFINITION. ENDCLASS.");
    const reg = new Registry().addFiles([test, main]);
    await reg.parseAsync();

    const object = reg.getObject("CLAS", "/namesp/cl_foobar") as ABAPObject;
    expect(object.getMainABAPFile()?.getFilename()).to.equal(main.getFilename());
  });

  it("filename with namespace, with dash", async () => {
    const reg = new Registry().addFile(new MemoryFile("/src/%23name-sp%23cl_foobar.clas.abap", "parser error"));
    expect(reg.getObjectCount().normal).to.equal(1);
    expect(reg.getFirstObject()!.getType()).to.equal("CLAS");
    expect(reg.getObject("CLAS", "/name-sp/cl_foobar")).to.not.equal(undefined);
  });

  it("Update unknown file, 1", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "IF moo = boo. ENDIF.");
    const registry = new Registry();
    expect(() => { registry.updateFile(file); }).to.throw("find: object not found");
  });

  it("Update unknown file, 2", async () => {
    const file = new MemoryFile("zfoobar.clas.abap", "WRITE hello.");
    const registry = new Registry().addFile(file);
    const update = new MemoryFile("zfoobar.clas.testclasses.abap", "WRITE hello..");
    expect(() => { registry.updateFile(update); }).to.throw("updateFile: file not found");
  });

  it("Remove files", async () => {
    const file1 = new MemoryFile("zfoobar.clas.abap", "WRITE hello.");
    const file2 = new MemoryFile("zfoobar.clas.testclasses.abap", "WRITE hello..");
    const registry = new Registry().addFiles([file1, file2]);

    expect(getABAPObjects(registry).length).to.equal(1);
    expect(getABAPObjects(registry)[0].getFiles().length).to.equal(2);

    registry.removeFile(file1);
    expect(getABAPObjects(registry).length).to.equal(1);
    expect(getABAPObjects(registry)[0].getFiles().length).to.equal(1);
    expect(getABAPObjects(registry)[0].getFiles()[0].getFilename()).to.equal("zfoobar.clas.testclasses.abap");

    registry.removeFile(file2);
    expect(getABAPObjects(registry).length).to.equal(0);

    expect(() => { registry.removeFile(file1); }).to.throw();
  });

  it("Add and update", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", `REPORT zfoobar.
DATA hello TYPE i.

START-OF-SELECTION.
  WRITE hello.
`);
    const registry = new Registry().addFile(file);
    expect(registry.findIssues().length).to.equal(0);

    const updated = new MemoryFile("zfoobar.prog.abap", "REPORT zfoobar.\nmoo boo\n");
    registry.updateFile(updated);
    const issues = registry.findIssues();
    expect(issues.length).to.equal(1);
  });

  it("Double parse should give the same issues, structure", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "IF foo = bar.\n");
    const registry = new Registry().addFile(file);
    expect(registry.findIssues().length).to.equal(1);
    expect(registry.findIssues().length).to.equal(1);
  });

  it("Double parse should give the same issues, parser errror", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "moo boo");
    const registry = new Registry().addFile(file);
    expect(registry.findIssues().length).to.equal(registry.findIssues().length);
  });

  it("Global interface, constant without VALUE", async () => {
    const abap = `INTERFACE if_t100_message.
  CONSTANTS: default_textid TYPE string.
ENDINTERFACE.`;
    const file = new MemoryFile("if_t100_message.intf.abap", abap);
    const registry = new Registry().addFile(file);
    // tests that no exceptions are thrown
    registry.findIssues();
  });

  it("Double parse should give the same issues, rule", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "BREAK-POINT.\n");
    const registry = new Registry().addFile(file);
    const expected = 3;
    expect(registry.findIssues().length).to.equal(expected);
    expect(registry.findIssues().length).to.equal(expected);
  });

  it("full windows path, main file", async () => {
    const file = new MemoryFile("C:\\Users\\foobar\\git\\transpiler\\packages\\abap-loader\\build\\test\\zprogram.prog.abap", "BREAK-POINT.");
    const reg = new Registry().addFile(file);
    await reg.parseAsync();
    expect(reg.getObjectCount().normal).to.equal(1);
    const abap = reg.getFirstObject() as ABAPObject | undefined;
    expect(abap?.getName()).to.equal("ZPROGRAM");
    expect(abap?.getMainABAPFile()).to.not.equal(undefined);
  });

  it("Special name, character > escaped", async () => {
    const reg = new Registry().addFile(new MemoryFile("%3e6.msag.xml", "xml"));
    expect(reg.getObjectCount().normal).to.equal(1);
    expect(reg.getFirstObject()!.getType()).to.equal("MSAG");
    expect(reg.getObject("MSAG", ">6")).to.not.equal(undefined);
  });

  it("Special name, <icon> program", async () => {
    const reg = new Registry().addFile(new MemoryFile("%3cicon%3e.prog.abap", "write 'hello'."));
    expect(reg.getObjectCount().normal).to.equal(1);
    expect(reg.getFirstObject()!.getType()).to.equal("PROG");
    expect(reg.getObject("PROG", "<icon>")).to.not.equal(undefined);
  });

  it("Special name, = escaped by abapGit", async () => {
    const reg = new Registry().addFiles([
      new MemoryFile("zmy_program%3d%3d%3dvc.prog.abap", "WRITE 'hello'."),
      new MemoryFile("zmy_program%3d%3d%3dvc.prog.screen_0100.abap", "PROCESS BEFORE OUTPUT."),
      new MemoryFile("zmy_program%3d%3d%3dvc.prog.xml", "<xml/>"),
    ]).parse();
    expect(reg.getObjectCount().normal).to.equal(1);
    const prog = reg.getObject("PROG", "ZMY_PROGRAM===VC") as ABAPObject | undefined;
    expect(prog).to.not.equal(undefined);
    expect(prog?.getMainABAPFile()?.getFilename()).to.equal("zmy_program%3d%3d%3dvc.prog.abap");
    expect(prog?.getXMLFile()?.getFilename()).to.equal("zmy_program%3d%3d%3dvc.prog.xml");
  });

  it("Special name, # escaped by abapGit as %2523, %23 is still the namespace", async () => {
    const reg = new Registry().addFiles([
      new MemoryFile("%23foo%23zvariant a%2523b c.scvi.xml", "<xml/>"),
    ]);
    expect(reg.getObject("SCVI", "/FOO/ZVARIANT A#B C")).to.not.equal(undefined);
  });

  it("Special name, escaped % is decoded once", async () => {
    const reg = new Registry().addFile(new MemoryFile("zfoo%253d.prog.abap", "WRITE 'hello'."));
    expect(reg.getObject("PROG", "ZFOO%3D")).to.not.equal(undefined);
  });

  it("Should give errors, not crash", async () => {
    const abap = `METHOD blah.
DATA tree TYPE if_types=>ts_type.
MOVE-CORRESPONDING structure TO tree.
ENDMETHOD.`;
    const reg = new Registry().addFile(new MemoryFile("zmethod123.prog.abap", abap));
    const issues = reg.findIssues();
    expect(issues.length).to.be.greaterThan(0);
  });

});

describe("Registry, filename lookups", () => {

  it("getFileByName and findObjectForFile, case insensitive name lookup", () => {
    const file = new MemoryFile("zcl_foo.clas.abap", "CLASS zcl_foo DEFINITION. ENDCLASS. CLASS zcl_foo IMPLEMENTATION. ENDCLASS.");
    const reg = new Registry().addFile(file);
    expect(reg.getFileByName("ZCL_FOO.CLAS.ABAP")).to.equal(file);
    expect(reg.findObjectForFile(file)?.getName()).to.equal("ZCL_FOO");
    expect(reg.getFileByName("zcl_bar.clas.abap")).to.equal(undefined);
  });

  it("findObjectForFile, file not in registry", () => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", "WRITE 1."));
    expect(reg.findObjectForFile(new MemoryFile("zbar.prog.abap", "WRITE 1."))).to.equal(undefined);
  });

  it("updateFile, lookup returns the new file", () => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", "WRITE 1."));
    const updated = new MemoryFile("zfoo.prog.abap", "WRITE 2.");
    reg.updateFile(updated);
    expect(reg.getFileByName("zfoo.prog.abap")).to.equal(updated);
    expect(reg.findObjectForFile(updated)?.getName()).to.equal("ZFOO");
  });

  it("removeFile, keeps other files of the object", () => {
    const main = new MemoryFile("zcl_foo.clas.abap", "CLASS zcl_foo DEFINITION. ENDCLASS. CLASS zcl_foo IMPLEMENTATION. ENDCLASS.");
    const xml = new MemoryFile("zcl_foo.clas.xml", "<xml/>");
    const reg = new Registry().addFiles([main, xml]);
    reg.removeFile(xml);
    expect(reg.getFileByName("zcl_foo.clas.xml")).to.equal(undefined);
    expect(reg.getFileByName("zcl_foo.clas.abap")).to.equal(main);
    reg.removeFile(main);
    expect(reg.getFileByName("zcl_foo.clas.abap")).to.equal(undefined);
    expect(reg.findObjectForFile(main)).to.equal(undefined);
  });

  it("dependency replaced by normal object", () => {
    const reg = new Registry();
    reg.addDependency(new MemoryFile("zfoo.prog.abap", "WRITE 1."));
    reg.addDependency(new MemoryFile("zfoo.prog.xml", "<xml/>"));
    const file = new MemoryFile("zfoo.prog.abap", "WRITE 2.");
    reg.addFile(file);
    expect(reg.getFileByName("zfoo.prog.abap")).to.equal(file);
    expect(reg.getFileByName("zfoo.prog.xml")).to.equal(undefined);
    expect(reg.isFileDependency("zfoo.prog.abap")).to.equal(false);
  });

  it("dependency, testclasses file is skipped", () => {
    const reg = new Registry();
    reg.addDependencies([
      new MemoryFile("zcl_foo.clas.abap", "CLASS zcl_foo DEFINITION PUBLIC. ENDCLASS. CLASS zcl_foo IMPLEMENTATION. ENDCLASS."),
      new MemoryFile("zcl_foo.clas.testclasses.abap", "CLASS ltcl_test DEFINITION FOR TESTING. ENDCLASS. CLASS ltcl_test IMPLEMENTATION. ENDCLASS."),
    ]);
    expect(reg.getFileByName("zcl_foo.clas.abap")).to.not.equal(undefined);
    expect(reg.getFileByName("zcl_foo.clas.testclasses.abap")).to.equal(undefined);
    expect(reg.getFirstObject()!.getFiles().length).to.equal(1);
  });

  it("dependency, testclasses file is kept if skipDependencyTestclasses = false", () => {
    const config = Config.getDefault().get();
    config.global.skipDependencyTestclasses = false;
    const reg = new Registry(new Config(JSON.stringify(config)));
    reg.addDependencies([
      new MemoryFile("zcl_foo.clas.abap", "CLASS zcl_foo DEFINITION PUBLIC. ENDCLASS. CLASS zcl_foo IMPLEMENTATION. ENDCLASS."),
      new MemoryFile("zcl_foo.clas.testclasses.abap", "CLASS ltcl_test DEFINITION FOR TESTING. ENDCLASS. CLASS ltcl_test IMPLEMENTATION. ENDCLASS."),
    ]);
    expect(reg.getFileByName("zcl_foo.clas.testclasses.abap")).to.not.equal(undefined);
    expect(reg.getFirstObject()!.getFiles().length).to.equal(2);
  });

  it("removeDependency", () => {
    const reg = new Registry();
    reg.addDependency(new MemoryFile("zfoo.prog.abap", "WRITE 1."));
    reg.removeDependency(reg.getFirstObject()!);
    expect(reg.getFileByName("zfoo.prog.abap")).to.equal(undefined);
  });

  it("clear", () => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", "WRITE 1."));
    reg.clear();
    expect(reg.getFileByName("zfoo.prog.abap")).to.equal(undefined);
  });

  it("non abapGit and excluded files are not found", () => {
    const reg = new Registry().addFile(new MemoryFile("README.md", "hello"));
    expect(reg.getFileByName("README.md")).to.equal(undefined);
  });

});

describe("Registry, object types", () => {

  it("Unknown object type", async () => {
    const file = new MemoryFile("abcd.abcd.abcd", "BREAK-POINT.");
    const registry = new Registry().addFile(file);
    const issues = registry.findIssues();
    expect(issues.length).to.equal(1);
    expect(issues[0].getKey()).to.equal("parser_error");
    expect(issues[0].getMessage()).to.include("not supported");
  });

  it("Unknown object type, .abap extension, file is ignored", async () => {
    const file = new MemoryFile("zprogram.abap", "BREAK-POINT.");
    const registry = new Registry().addFile(file);
    const issues = registry.findIssues();
    expect(issues.length).to.equal(0);
    expect(registry.getObjectCount().normal).to.equal(0);
  });

  it("Unknown object type, multi files", async () => {
    const file2 = new MemoryFile("src/zprog.prog.abap", "REPORT zprog.\n");
    const file1 = new MemoryFile("LICENSE", "moo");
    const registry = new Registry().addFile(file1).addFile(file2);
    const issues = registry.findIssues();

    expect(issues.length).to.equal(0);
  });

  it("Object type = PROG", async () => {
    const file = new MemoryFile("zfoobar.prog.abap", "BREAK-POINT.");
    const registry = new Registry().addFile(file);
    expect(registry.getObjectCount().normal).to.equal(1);
    expect(registry.getFirstObject()!.getType()).to.equal("PROG");
  });

  it("Object type = W3MI", async () => {
    const file = new MemoryFile("background.w3mi.data.png", "moo");
    const registry = new Registry().addFile(file);
    expect(registry.getObjectCount().normal).to.equal(1);
    expect(registry.getFirstObject()!.getType()).to.equal("W3MI");
  });

  it("generator, yield", async () => {
    const file1 = new MemoryFile("file1.w3mi.data.png", "moo");
    const file2 = new MemoryFile("file2.w3mi.data.png", "moo");
    const registry = new Registry().addFile(file1).addFile(file2);

    expect(registry.getObjectCount().normal).to.equal(2);

    let ret = "";
    for (const a of registry.getObjects()) {
      ret = ret + a.getName();
    }
    expect(ret).to.equal("FILE1FILE2");
  });

  it("add and remove", async () => {
    const file = new MemoryFile("background.w3mi.data.png", "moo");
    const registry = new Registry().addFile(file);
    expect(registry.getObjectCount().normal).to.equal(1);
    const obj = registry.getFirstObject();
    expect(obj!.getType()).to.equal("W3MI");

    registry.removeFile(file);
    expect(registry.getObjectCount().normal).to.equal(0);
  });

  it("add two with same name", async () => {
    const file1 = new MemoryFile("background.tran.xml", "moo");
    const file2 = new MemoryFile("background.prog.xml", "moo");
    const registry = new Registry().addFile(file1).addFile(file2);

    expect(registry.getObjectCount().normal).to.equal(2);
  });

  it("double add, first dependency next real", async () => {
    const filename = "background.w3mi.data.png";
    const file = new MemoryFile(filename, "moo");
    const registry = new Registry();
    registry.addDependency(file);
    registry.addFile(file);

    expect(registry.getObjectCount().normal).to.equal(1);
    expect(registry.isFileDependency(filename)).to.equal(false);
    expect(registry.isDependency(registry.getFirstObject()!)).to.equal(false);
  });

  it("allows duplicate filenames by default", async () => {
    const file1 = new MemoryFile("/deps/zcl_class.clas.abap", "deps");
    const file2 = new MemoryFile("/real/zcl_class.clas.abap", "real");
    const registry = new Registry().addFile(file1).addFile(file2);

    expect(registry.getObjectCount().normal).to.equal(1);
  });

  it("throws for duplicate filenames if configured", async () => {
    const config = Config.getDefault();
    config.getGlobal().errorOnDuplicateFilenames = true;

    const file1 = new MemoryFile("/deps/zcl_class.clas.abap", "deps");
    const file2 = new MemoryFile("/real/zcl_class.clas.abap", "real");
    const registry = new Registry(config).addFile(file1);

    expect(() => registry.addFile(file2)).to.throw("Duplicate filename");
  });

  it("throws for duplicate filenames in dependencies if configured", async () => {
    const config = Config.getDefault();
    config.getGlobal().errorOnDuplicateFilenames = true;

    const file1 = new MemoryFile("/deps1/zcl_class.clas.abap", "deps1");
    const file2 = new MemoryFile("/deps2/zcl_class.clas.abap", "deps2");
    const registry = new Registry(config).addDependency(file1);

    expect(() => registry.addDependency(file2)).to.throw("Duplicate filename");
  });

  it("throws for duplicate dependency and normal filenames if configured", async () => {
    const config = Config.getDefault();
    config.getGlobal().errorOnDuplicateFilenames = true;

    const file1 = new MemoryFile("/deps/zcl_class.clas.abap", "deps");
    const file2 = new MemoryFile("/real/zcl_class.clas.abap", "real");
    const registry = new Registry(config).addDependency(file1);

    expect(() => registry.addFile(file2)).to.throw("Duplicate filename");
  });

  it("ignores package.devc.xml when checking duplicate filenames", async () => {
    const config = Config.getDefault();
    config.getGlobal().errorOnDuplicateFilenames = true;

    const file1 = new MemoryFile("/deps/package.devc.xml", "deps");
    const file2 = new MemoryFile("/real/package.devc.xml", "real");
    const registry = new Registry(config).addFile(file1).addFile(file2);

    expect(registry.getObjectCount().normal).to.equal(1);
  });

});


describe("exclude list", () => {

  function getConfig(rules: any): Config {
    const conf: any = {
      global: {
        files: "/src/**/*.*",
        skipGeneratedGatewayClasses: true,
        skipGeneratedPersistentClasses: true,
        skipGeneratedFunctionGroups: true,

      },
      dependencies: [],
      syntax: {
        version: Version.v702,
        errorNamespace: "^(Z|Y)",
        globalConstants: [],
        ambigiousVoids: [],
        globalMacros: [],
      },
      rules: rules,
    };

    return new Config(JSON.stringify(conf));
  }

  it("will return parser errors about unknown objects types", () => {
    const file = new MemoryFile("foo.abcd.abap", "BREAK-POINT.\n");
    const registry = new Registry().addFile(file);
    const issues = registry.findIssues();
    expect(issues.length).to.equal(1);
    expect(issues[0].getKey()).to.equal("parser_error");
    expect(issues[0].getMessage()).to.include("not supported");
  });

  it("will not return parser errors about unknown objects types for globally excluded files", () => {
    const config = getConfig({});
    config.getGlobal().exclude = ["foo.abcd.abap"];

    const file = new MemoryFile("foo.abcd.abap", "BREAK-POINT.");

    let registry = new Registry(config).addFile(file);
    registry.findIssues();

    registry = new Registry(config).addFile(file);
    const issues = registry.findIssues();
    expect(issues.length).to.equal(0);
  });

  it("will not return parser issues globally noIssue files", () => {
    const config = getConfig({"parser_error": true});
    config.getGlobal().noIssues = ["foo.prog.abap"];

    const file = new MemoryFile("foo.prog.abap", "BREAK-POINT.\nsdfdsfs");

    let registry = new Registry(config).addFile(file);
    registry.findIssues();

    registry = new Registry(config).addFile(file);
    const issues = registry.findIssues();
    expect(issues.length).to.equal(0);
  });

  it("noIssues as object, the rules listed are still reported for the files", () => {
    const rules = {"parser_error": true, "space_before_dot": true};
    const file = new MemoryFile("foo.prog.abap", "WRITE 'a'    .\nsdfdsfs.");
    const keys = (config: Config) => new Registry(config).addFile(file).findIssues().map(i => i.getKey()).sort();

    const all = getConfig(rules);
    expect(keys(all)).to.deep.equal(["parser_error", "space_before_dot"]);

    const none = getConfig(rules);
    none.getGlobal().noIssues = ["foo.prog.abap"];
    expect(keys(none)).to.deep.equal([]);

    const except = getConfig(rules);
    except.getGlobal().noIssues = [{pattern: "foo.prog.abap", except: ["parser_error"]}];
    expect(keys(except)).to.deep.equal(["parser_error"]);
  });

  it("noIssues as object, without except no issues are reported, like the string", () => {
    const config = getConfig({"parser_error": true, "space_before_dot": true});
    config.getGlobal().noIssues = [{pattern: "FOO.prog.abap"}];

    const file = new MemoryFile("foo.prog.abap", "WRITE 'a'    .\nsdfdsfs.");
    const issues = new Registry(config).addFile(file).findIssues();
    expect(issues.length).to.equal(0);
  });

  it("noIssues as object, a rule exclude still applies", () => {
    const config = getConfig({"parser_error": {"exclude": ["foo.prog.abap"]}, "space_before_dot": true});
    config.getGlobal().noIssues = [{pattern: "foo.prog.abap", except: ["parser_error"]}];

    const file = new MemoryFile("foo.prog.abap", "WRITE 'a'    .\nsdfdsfs.");
    const issues = new Registry(config).addFile(file).findIssues();
    expect(issues.length).to.equal(0);
  });

  it("noIssues as object, other files are not affected", () => {
    const config = getConfig({"parser_error": true, "space_before_dot": true});
    config.getGlobal().noIssues = [{pattern: "foo.prog.abap", except: ["parser_error"]}];

    const foo = new MemoryFile("foo.prog.abap", "WRITE 'a'    .");
    const bar = new MemoryFile("bar.prog.abap", "WRITE 'a'    .");
    const issues = new Registry(config).addFile(foo).addFile(bar).findIssues();
    expect(issues.length).to.equal(1);
    expect(issues[0].getFilename()).to.equal("bar.prog.abap");
    expect(issues[0].getKey()).to.equal("space_before_dot");
  });

  it("noIssues as object, mixed with strings, each entry for the files it matches", () => {
    const config = getConfig({"parser_error": true, "space_before_dot": true});
    config.getGlobal().noIssues = ["bar.prog.abap", {pattern: "foo.prog.abap", except: ["parser_error"]}];

    const foo = new MemoryFile("foo.prog.abap", "WRITE 'a'    .\nsdfdsfs.");
    const bar = new MemoryFile("bar.prog.abap", "WRITE 'a'    .\nsdfdsfs.");
    const issues = new Registry(config).addFile(foo).addFile(bar).findIssues();
    expect(issues.length).to.equal(1);
    expect(issues[0].getFilename()).to.equal("foo.prog.abap");
    expect(issues[0].getKey()).to.equal("parser_error");
  });

  it("noIssues as object, a file matched by two entries, an issue is reported only if both except it", () => {
    const config = getConfig({"parser_error": true, "space_before_dot": true});
    const file = new MemoryFile("foo.prog.abap", "WRITE 'a'    .\nsdfdsfs.");
    const keys = () => new Registry(config).addFile(file).findIssues().map(i => i.getKey()).sort();

    config.getGlobal().noIssues = ["foo", {pattern: "foo.prog.abap", except: ["parser_error"]}];
    expect(keys()).to.deep.equal([]);

    config.getGlobal().noIssues = [
      {pattern: "foo", except: ["parser_error", "space_before_dot"]},
      {pattern: "foo.prog.abap", except: ["parser_error"]}];
    expect(keys()).to.deep.equal(["parser_error"]);
  });

  it("will exclude issues based on the global exclude patterns", () => {

    const config = getConfig({
      "space_before_dot": true,
    });

    const file = new MemoryFile("foo.prog.abap", "BREAK-POINT    .");

    config.getGlobal().exclude = ["FOO.prog.abap"];
    let registry = new Registry(config).addFile(file);
    expect(registry.findIssues().length).to.equal(0);

    config.getGlobal().exclude = [];
    registry = new Registry(config).addFile(file);
    expect(registry.findIssues().length).to.equal(1);

    config.getGlobal().exclude = [".*\.abap"];
    registry = new Registry(config).addFile(file);
    expect(registry.findIssues().length).to.equal(0);

  });

  it("will not crash with an undefined global exclude list", () => {

    const config = getConfig({
      "space_before_dot": true,
    });

    const file = new MemoryFile("foo.prog.abap", "BREAK-POINT    .");

    delete config.getGlobal().exclude;
    const registry = new Registry(config).addFile(file);
    expect(registry.findIssues().length).to.equal(1);

  });

  it("will exclude issues based on the local exclude patterns", () => {

    const config = getConfig({
      "space_before_dot": {
        exclude: ["FOO.prog.abap"],
      },
    });

    const file = new MemoryFile("foo.prog.abap", "BREAK-POINT    .");

    const registry = new Registry(config).addFile(file);
    expect(registry.findIssues().length).to.equal(0);

  });

  it("will not exclude issues which are not ignored", () => {
    const config = getConfig({
      "space_before_dot": true,
    });

    const file = new MemoryFile("foo.prog.abap", "BREAK-POINT    .");

    const registry = new Registry(config).addFile(file);
    expect(registry.findIssues().length).to.equal(1);
  });

  it("getObjectsByType", async () => {
    const file1 = new MemoryFile("file1.w3mi.data.png", "moo");
    const file2 = new MemoryFile("file2.w3mi.data.png", "moo");
    const registry = new Registry().addFile(file1).addFile(file2);

    expect(registry.getObjectCount().normal).to.equal(2);

    let ret = "";
    for (const a of registry.getObjectsByType("W3MI")) {
      ret = ret + a.getName();
    }
    expect(ret).to.equal("FILE1FILE2");

    ret = "";
    registry.removeFile(file1);
    for (const a of registry.getObjectsByType("W3MI")) {
      ret = ret + a.getName();
    }
    expect(ret).to.equal("FILE2");

    expect(Array.from(registry.getObjectsByType("SDFDSFD")).length).to.equal(0);
  });

  it("identical filename in deps and in repo", async () => {
    const registry = new Registry();

    const file1 = new MemoryFile("/deps/zcl_class.clas.abap", "deps");
    registry.addDependency(file1);
    expect(registry.getObjectCount().normal).to.equal(0);

    const file2 = new MemoryFile("/real/zcl_class.clas.abap", "real");
    registry.addFile(file2);

    expect(registry.getObjectCount().normal).to.equal(1);
    const file = registry.getFirstObject()?.getFiles()[0];
    expect(file?.getFilename()).to.include("real");
    expect(file?.getRaw()).to.equal("real");
  });

  it("add dependency", async () => {
    const registry = new Registry();

    const file1 = new MemoryFile("/deps/zcl_class.clas.abap", "deps");
    registry.addDependency(file1);

    expect(registry.isFileDependency(file1.getFilename())).to.equal(true);
  });

  it("add same dependency multiple times ", async () => {
    const registry = new Registry();

    const file1 = new MemoryFile("/deps/zdtel.dtel.xml", "deps");
    registry.addDependency(file1);
    registry.addDependency(file1);

    expect(registry.isFileDependency(file1.getFilename())).to.equal(true);
    const obj = registry.getObject("DTEL", "ZDTEL") as DataElement | undefined;
    expect(obj).to.not.equal(undefined);
    expect(obj?.getFiles().length).to.equal(1);
  });

  it("get info on risk and duration", async () => {
    const registry = new Registry();

    const file1 = new MemoryFile("zcl_bar.clas.testclasses.abap", `
CLASS ltcl_test DEFINITION FOR TESTING DURATION SHORT RISK LEVEL CRITICAL FINAL.
  PRIVATE SECTION.
ENDCLASS.
CLASS ltcl_test IMPLEMENTATION.
ENDCLASS.`);
    registry.addFile(file1);
    registry.parse();

    expect(registry.getObjectCount().normal).to.equal(1);
    const file = (registry.getFirstObject() as Class).getABAPFiles()[0];
    const lcl = file.getInfo().getClassDefinitionByName("ltcl_test");
    expect(lcl?.riskLevel).to.equal(RiskLevel.critical);
    expect(lcl?.duration).to.equal(Duration.short);
  });

  it("get info on FOR BEHAVIOR OF", async () => {
    const registry = new Registry();

    registry.addFile(new MemoryFile("zbp_i_booking.clas.abap", `
CLASS zbp_i_booking DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_booking.
ENDCLASS.
CLASS zbp_i_booking IMPLEMENTATION.
ENDCLASS.`));
    registry.parse();

    const file = (registry.getFirstObject() as Class).getABAPFiles()[0];
    const def = file.getInfo().getClassDefinitionByName("zbp_i_booking");
    expect(def?.behaviorDefinitionName).to.equal("zi_booking");
  });

  it("get info on FOR EVENTS OF, not a behavior pool", async () => {
    const registry = new Registry();

    registry.addFile(new MemoryFile("zbp_e_booking.clas.abap", `
CLASS zbp_e_booking DEFINITION PUBLIC ABSTRACT FINAL FOR EVENTS OF zi_booking.
ENDCLASS.
CLASS zbp_e_booking IMPLEMENTATION.
ENDCLASS.`));
    registry.parse();

    const file = (registry.getFirstObject() as Class).getABAPFiles()[0];
    const def = file.getInfo().getClassDefinitionByName("zbp_e_booking");
    expect(def?.behaviorDefinitionName).to.equal(undefined);
  });

  for (const [statement, level] of [["DATA", AttributeLevel.Instance], ["CLASS-DATA", AttributeLevel.Static]]) {
    it("get info on " + statement + " READ-ONLY modifiers, not literals", () => {
      const registry = new Registry().addFile(new MemoryFile("zcl_ro.clas.abap", `
CLASS zcl_ro DEFINITION PUBLIC FINAL.
  PUBLIC SECTION.
    ${statement} text TYPE string VALUE ' READ-ONLY'.
    ${statement} string TYPE string VALUE \` READ-ONLY\`.
    ${statement} component TYPE i VALUE read-only.
    ${statement} actual TYPE i READ-ONLY.
    ${statement} keyed TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line READ-ONLY.
    ${statement} empty TYPE STANDARD TABLE OF i WITH EMPTY KEY READ-ONLY.
    ${statement} front TYPE STANDARD TABLE OF i READ-ONLY WITH EMPTY KEY.
    ${statement} range TYPE RANGE OF i READ-ONLY.
    ${statement} derived TYPE STRUCTURE FOR CREATE zentity READ-ONLY.
    ${statement} table TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    ${statement} result TYPE TABLE FOR READ RESULT zentity.
    ${statement} read TYPE SORTED TABLE OF ty WITH UNIQUE KEY read.
ENDCLASS.
CLASS zcl_ro IMPLEMENTATION.
ENDCLASS.`)).parse();

      const attributes = getABAPObjects(registry)[0].getABAPFiles()[0]
        .getInfo().getClassDefinitionByName("zcl_ro")!.attributes;
      expect(attributes.map(a => ({name: a.name, readOnly: a.readOnly}))).to.deep.equal([
        {name: "text", readOnly: false},
        {name: "string", readOnly: false},
        {name: "component", readOnly: false},
        {name: "actual", readOnly: true},
        {name: "keyed", readOnly: true},
        {name: "empty", readOnly: true},
        {name: "front", readOnly: true},
        {name: "range", readOnly: true},
        {name: "derived", readOnly: true},
        {name: "table", readOnly: false},
        {name: "result", readOnly: false},
        {name: "read", readOnly: false},
      ]);
      expect(attributes.every(a => a.level === level)).to.equal(true);
    });
  }

  it("get info on structured attributes without listing their components", () => {
    const registry = new Registry().addFile(new MemoryFile("zcl_ro.clas.abap", `
CLASS zcl_ro DEFINITION PUBLIC FINAL.
  PUBLIC SECTION.
    DATA: BEGIN OF instance READ-ONLY,
            BEGIN OF nested,
              field TYPE i,
            END OF nested,
          END OF instance.
    CLASS-DATA: BEGIN OF shared READ-ONLY,
                  field TYPE i,
                END OF shared.
  PROTECTED SECTION.
    DATA: BEGIN OF mutable,
            text TYPE string VALUE ' READ-ONLY',
          END OF mutable.
  PRIVATE SECTION.
    CLASS-DATA: BEGIN OF hidden,
                  field TYPE i,
                END OF hidden.
ENDCLASS.
CLASS zcl_ro IMPLEMENTATION.
ENDCLASS.`)).parse();

    const attributes = getABAPObjects(registry)[0].getABAPFiles()[0]
      .getInfo().getClassDefinitionByName("zcl_ro")!.attributes;
    expect(attributes.map(a => ({name: a.name, level: a.level, readOnly: a.readOnly, visibility: a.visibility})))
      .to.have.deep.members([
        {name: "instance", level: AttributeLevel.Instance, readOnly: true, visibility: Visibility.Public},
        {name: "shared", level: AttributeLevel.Static, readOnly: true, visibility: Visibility.Public},
        {name: "mutable", level: AttributeLevel.Instance, readOnly: false, visibility: Visibility.Protected},
        {name: "hidden", level: AttributeLevel.Static, readOnly: false, visibility: Visibility.Private},
      ]);
    const identifier = attributes.find(a => a.name === "instance")!.identifier;
    expect(identifier.getName()).to.equal("instance");
    expect(identifier.getFilename()).to.equal("zcl_ro.clas.abap");
    expect(identifier.getStart().getRow()).to.equal(4);
    expect(identifier.getStart().getCol()).to.equal(20);
  });

  it("get info on structured interface attributes", () => {
    const registry = new Registry().addFile(new MemoryFile("zif_ro.intf.abap", `
INTERFACE zif_ro PUBLIC.
  DATA: BEGIN OF value,
          field TYPE i,
        END OF value.
ENDINTERFACE.`)).parse();

    const attributes = getABAPObjects(registry)[0].getABAPFiles()[0]
      .getInfo().getInterfaceDefinitionByName("zif_ro")!.attributes;
    expect(attributes.map(a => ({name: a.name, level: a.level, readOnly: a.readOnly, visibility: a.visibility})))
      .to.deep.equal([
        {name: "value", level: AttributeLevel.Instance, readOnly: false, visibility: Visibility.Public},
      ]);
  });

});

describe("Registry, procedure bodies of dependencies", () => {
  const clas = (name: string, body: string) => `CLASS ${name} DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING iv TYPE i RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
  METHOD run.
${body}
  ENDMETHOD.
ENDCLASS.`;
  const writes = (o: ABAPObject) => o.getABAPFiles().flatMap(f => f.getStatements()).filter(s => s.get() instanceof Write).length;

  it("are not parsed, project code uses the definition", () => {
    const reg = new Registry()
      .addDependency(new MemoryFile("zcl_dep.clas.abap", clas("zcl_dep", "    WRITE iv.\n    rv = |{ iv }|.")))
      .addFile(new MemoryFile("zcl_prj.clas.abap", clas("zcl_prj", "    WRITE iv.\n    rv = zcl_dep=>run( iv ).")))
      .parse();
    const dep = reg.getObject("CLAS", "ZCL_DEP") as Class;
    const prj = reg.getObject("CLAS", "ZCL_PRJ") as Class;
    expect(writes(dep)).to.equal(0);
    expect(writes(prj)).to.equal(1);
    expect(dep.getDefinition()?.getMethodDefinitions().getByName("run")?.getParameters().getAll().length).to.equal(2);
    expect(new SyntaxLogic(reg, prj).run().issues).to.deep.equal([]);
  });

  it("are not parsed when the editor asks for the file, nothing is found inside them", () => {
    const uri = "file:///deps/zcl_dep.clas.abap";
    const reg = new Registry()
      .addDependency(new MemoryFile(uri, clas("zcl_dep", "    DATA lv_count TYPE i.\n    WRITE lv_count.")))
      .parse();
    const dep = reg.getObject("CLAS", "ZCL_DEP") as Class;
    const server = new LanguageServer(reg);
    const inBody = {textDocument: {uri}, position: {line: 7, character: 11}};
    expect(server.hover(inBody)).to.equal(undefined);
    expect(server.gotoDefinition(inBody)).to.equal(undefined);
    expect(JSON.stringify(server.hover({textDocument: {uri}, position: {line: 5, character: 10}}))).to.include("run");
    expect(writes(dep)).to.equal(0);
  });

  const config = (skip: boolean | undefined) => {
    const conf = Config.getDefault().get();
    if (skip === undefined) {
      delete conf.global.skipDependencyProcedures;
    } else {
      conf.global.skipDependencyProcedures = skip;
    }
    return new Config(JSON.stringify(conf));
  };
  const fugrXML = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <INCLUDES>
    <SOBJ_NAME>LZFGTOP</SOBJ_NAME>
    <SOBJ_NAME>SAPLZFG</SOBJ_NAME>
   </INCLUDES>
   <FUNCTIONS>
    <item>
     <FUNCNAME>Z_FM</FUNCNAME>
     <IMPORT>
      <RSIMP>
       <PARAMETER>IV</PARAMETER>
       <TYP>I</TYP>
      </RSIMP>
     </IMPORT>
    </item>
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;
  const fugrFiles = [
    new MemoryFile("zfg.fugr.xml", fugrXML),
    new MemoryFile("zfg.fugr.saplzfg.abap", "INCLUDE lzfgtop.\nINCLUDE lzfguxx."),
    new MemoryFile("zfg.fugr.lzfgtop.abap", "FUNCTION-POOL zfg."),
    new MemoryFile("zfg.fugr.z_fm.abap", "FUNCTION z_fm.\n  WRITE iv.\nENDFUNCTION.")];

  it("of function modules are not parsed, project code calls them", () => {
    const reg = new Registry().addDependencies(fugrFiles)
      .addFile(new MemoryFile("zprog.prog.abap", "CALL FUNCTION 'Z_FM' EXPORTING iv = 1."))
      .parse();
    expect(writes(reg.getObject("FUGR", "ZFG") as ABAPObject)).to.equal(0);
    expect(new SyntaxLogic(reg, reg.getObject("PROG", "ZPROG") as ABAPObject).run().issues).to.deep.equal([]);
  });

  it("of FORMs in a dependency include are not parsed, a project program INCLUDEs it and PERFORMs them", () => {
    const reg = new Registry()
      .addDependency(new MemoryFile("zdep_inc.prog.abap", "FORM run USING iv TYPE i.\n  WRITE iv.\nENDFORM."))
      .addDependency(new MemoryFile("zdep_inc.prog.xml", "<SUBC>I</SUBC>"))
      .addFile(new MemoryFile("zprog.prog.abap", "INCLUDE zdep_inc.\nSTART-OF-SELECTION.\n  PERFORM run USING 1."))
      .parse();
    expect(writes(reg.getObject("PROG", "ZDEP_INC") as ABAPObject)).to.equal(0);
    expect(new SyntaxLogic(reg, reg.getObject("PROG", "ZPROG") as ABAPObject).run().issues).to.deep.equal([]);
  });

  it("are parsed with skipDependencyProcedures false, skipped when the key is missing", () => {
    const reg = new Registry(config(false))
      .addDependency(new MemoryFile("zcl_dep.clas.abap", clas("zcl_dep", "    WRITE iv.")))
      .addDependencies(fugrFiles)
      .parse();
    const dep = reg.getObject("CLAS", "ZCL_DEP") as Class;
    const fugr = reg.getObject("FUGR", "ZFG") as ABAPObject;
    expect(writes(dep)).to.equal(1);
    expect(writes(fugr)).to.equal(1);
    reg.setConfig(config(undefined));
    reg.parse();
    expect(writes(dep)).to.equal(0);
    expect(writes(fugr)).to.equal(0);
  });

  it("of project objects are parsed", () => {
    const reg = new Registry().addFiles(fugrFiles).parse();
    expect(writes(reg.getObject("FUGR", "ZFG") as ABAPObject)).to.equal(1);
  });

});

describe("Registry, parse runs only after changes", () => {
  const dtelXML = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>testing</DDTEXT>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000001</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
  const ttypXML = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TTYP" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD40V>
    <TYPENAME>ZTTYP</TYPENAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <ROWTYPE>ZDTEL</ROWTYPE>
    <ROWKIND>E</ROWKIND>
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
    <DDTEXT>testing</DDTEXT>
   </DD40V>
  </asx:values>
 </asx:abap>
</abapGit>`;
  const dtel = new MemoryFile("zdtel.dtel.xml", dtelXML);
  const ttyp = new MemoryFile("zttyp.ttyp.xml", ttypXML);

  // the table type does not cache its type, each parse pass sets its references again
  function ttypReferences(reg: IRegistry): (string | undefined)[] {
    return reg.getDDICReferences().listUsing(reg.getObject("TTYP", "ZTTYP")!).map(u => u.object?.getName());
  }

  async function countPasses(callback: () => unknown): Promise<number> {
    const original = FindGlobalDefinitions.prototype.run;
    let count = 0;
    FindGlobalDefinitions.prototype.run = function (...args) {
      count++;
      return original.apply(this, args);
    };
    try {
      await callback();
    } finally {
      FindGlobalDefinitions.prototype.run = original;
    }
    return count;
  }


  it("every object type is clean after parse()", () => {
    const reg = new Registry();
    for (const key in Objects) {
      const constructor = (Objects as any)[key];
      if (typeof constructor === "function") {
        const type = new constructor("DUMMY").getType().toLowerCase();
        reg.addFile(new MemoryFile("zdirty." + type + ".xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0"><asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values/></asx:abap></abapGit>`));
      }
    }
    reg.parse();
    expect([...reg.getObjects()].filter(o => o.isDirty()).map(o => o.getType())).to.deep.equal([]);
  });

  it("parseAsync() without changes does not repeat the pass", async () => {
    const reg = new Registry().addFiles([dtel, ttyp]);
    expect(await countPasses(() => reg.parseAsync())).to.equal(1);
    expect(await countPasses(() => reg.parseAsync())).to.equal(0);
  });

  it("parse() and findIssuesObject() without changes do not repeat the pass", async () => {
    const reg = new Registry().addFiles([dtel, ttyp, new MemoryFile("zfoo.prog.abap", "WRITE 'hello'.")]);
    expect(await countPasses(() => reg.parse())).to.equal(1);
    expect(await countPasses(() => {
      reg.parse();
      reg.findIssuesObject(reg.getObject("PROG", "ZFOO")!);
      reg.findIssues();
    })).to.equal(0);
  });

  it("updateFile, the next parse() runs the pass", async () => {
    const reg = new Registry().addFiles([dtel, ttyp]);
    reg.parse();
    reg.updateFile(new MemoryFile("zdtel.dtel.xml", dtelXML.replace("testing", "changed")));
    expect(await countPasses(() => reg.parse())).to.equal(1);
  });

  it("setConfig, the objects parsed on demand, the next parse() runs the pass", async () => {
    const reg = new Registry().addFile(dtel);
    reg.parse();
    reg.setConfig(Config.getDefault());
    // a getter parses the data element on demand
    expect((reg.getObject("DTEL", "ZDTEL") as DataElement).getDataType()).to.equal("CHAR");
    expect(await countPasses(() => reg.parse())).to.equal(1);
  });

  it("updateFile while parseAsync() waits for the progress, the next parse() runs the pass", async () => {
    const prog = (text: string) => new MemoryFile("zfoo.prog.abap", text);
    const reg = new Registry().addFiles([prog("WRITE 'a'."), new MemoryFile("zbar.prog.abap", "WRITE 'b'.")]);
    let ticks = 0;
    // like the language server, its progress gives other requests a chance to run
    const progress = {
      set: () => undefined,
      tickSync: () => undefined,
      tick: async () => {
        ticks++;
        if (ticks === 2) {
          reg.updateFile(prog("WRITE 'c'."));
          LSPUtils.getABAPFile(reg, "zfoo.prog.abap");
        }
        await new Promise(resolve => setTimeout(resolve, 0));
      },
    };
    await reg.parseAsync({progress});
    expect(ticks).to.be.greaterThan(1);
    expect(await countPasses(() => reg.parse())).to.equal(1);
  });

  it("the pass fails, the next parse() runs it again", async () => {
    const reg = new Registry().addFiles([dtel, ttyp]);
    const original = FindGlobalDefinitions.prototype.run;
    FindGlobalDefinitions.prototype.run = () => { throw new Error("pass failed"); };
    try {
      expect(() => reg.parse()).to.throw("pass failed");
    } finally {
      FindGlobalDefinitions.prototype.run = original;
    }
    expect(await countPasses(() => reg.parse())).to.equal(1);
  });

  it("the pass fails in parseAsync(), the next parseAsync() runs it again", async () => {
    const reg = new Registry().addFiles([dtel, ttyp]);
    const original = FindGlobalDefinitions.prototype.run;
    FindGlobalDefinitions.prototype.run = () => { throw new Error("pass failed"); };
    let failed = false;
    try {
      await reg.parseAsync();
    } catch {
      failed = true;
    } finally {
      FindGlobalDefinitions.prototype.run = original;
    }
    expect(failed).to.equal(true);
    expect(await countPasses(() => reg.parseAsync())).to.equal(1);
  });

  it("setConfig, the next parse() runs the pass", async () => {
    const reg = new Registry().addFiles([dtel, ttyp]);
    reg.parse();
    reg.setConfig(Config.getDefault());
    expect(await countPasses(() => reg.parse())).to.equal(1);
  });

  it("removed object, references to it are updated", () => {
    const reg = new Registry().addFiles([dtel, ttyp]);
    reg.parse();
    expect(ttypReferences(reg)).to.deep.equal(["ZDTEL"]);

    reg.removeFile(dtel);
    reg.parse();
    expect(ttypReferences(reg)).to.deep.equal([]);
  });

  it("removeDependency, references to the object are updated", () => {
    const reg = new Registry().addFile(ttyp).addDependency(dtel);
    reg.parse();
    expect(ttypReferences(reg)).to.deep.equal(["ZDTEL"]);

    reg.removeDependency(reg.getObject("DTEL", "ZDTEL")!);
    reg.parse();
    expect(ttypReferences(reg)).to.deep.equal([]);
  });

  it("added object, read before parse(), references to it are updated", () => {
    const reg = new Registry().addFile(ttyp);
    reg.parse();
    expect(ttypReferences(reg)).to.deep.equal([]);

    reg.addFile(dtel);
    // reading the object parses it on demand, the registry pass is still due
    expect((reg.getObject("DTEL", "ZDTEL") as DataElement).getDataType()).to.equal("CHAR");
    reg.parse();
    expect(ttypReferences(reg)).to.deep.equal(["ZDTEL"]);
  });

  it("updated class, parsed on demand before parse(), its definition is built again", () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    METHODS bar.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zcl_foo.clas.abap", abap));
    reg.parse();
    const clas = reg.getObject("CLAS", "ZCL_FOO") as Class;
    expect(clas.getDefinition()).to.not.equal(undefined);

    reg.updateFile(new MemoryFile("zcl_foo.clas.abap", abap.replace("bar", "baz")));
    // the language server reads a file this way, it parses the object alone, without the registry pass
    LSPUtils.getABAPFile(reg, "zcl_foo.clas.abap");
    reg.parse();
    expect(clas.getDefinition()?.getMethodDefinitions().getByName("BAZ")).to.not.equal(undefined);
  });

  it("removeFile, the object keeps a file and is parsed on demand, the next parse() runs the pass", async () => {
    const main = new MemoryFile("zcl_bar.clas.abap", `CLASS zcl_bar DEFINITION PUBLIC.
ENDCLASS.
CLASS zcl_bar IMPLEMENTATION.
ENDCLASS.`);
    const locals = new MemoryFile("zcl_bar.clas.locals_imp.abap", `CLASS lcl_bar DEFINITION.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.`);
    const reg = new Registry().addFiles([main, locals]);
    reg.parse();
    reg.removeFile(locals);
    LSPUtils.getABAPFile(reg, "zcl_bar.clas.abap");
    expect(await countPasses(() => reg.parse())).to.equal(1);
  });

  it("updateFile, syntax run before parse(), the syntax errors are those of the new file", () => {
    const changed = (name: string) => new MemoryFile("zchanged.prog.abap", `REPORT zchanged.
${name} = 2.`);
    const reg = new Registry().addFile(changed("before"));
    const errors = () => reg.findIssues().filter(i => i.getKey() === "check_syntax").map(i => i.getMessage());
    expect(errors()).to.deep.equal([`"before" not found, Target`]);

    reg.updateFile(changed("after"));
    // the object is not parsed yet, so nothing is found
    expect(new SyntaxLogic(reg, reg.getObject("PROG", "ZCHANGED") as ABAPObject).run().issues).to.deep.equal([]);
    expect(errors()).to.deep.equal([`"after" not found, Target`]);
  });

  it("updateFile, references requested before parse(), no syntax errors in the unchanged users of a class", () => {
    const clas = (text: string) => new MemoryFile("zcl_changed.clas.abap", `CLASS zcl_changed DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS zcl_changed IMPLEMENTATION.
  METHOD run.
    WRITE '${text}'.
  ENDMETHOD.
ENDCLASS.`);
    const reg = new Registry().addFiles([clas("before"), new MemoryFile("zuser.prog.abap", `REPORT zuser.
zcl_changed=>run( ).`)]).parse();

    reg.updateFile(clas("after"));
    // runs the syntax of the program for the first time
    new LanguageServer(reg).references({textDocument: {uri: "zcl_changed.clas.abap"}, position: {line: 2, character: 19}});
    expect(reg.findIssues().filter(i => i.getKey() === "check_syntax").map(i => i.getMessage())).to.deep.equal([]);
  });

  it("updateFile, the syntax results of the other objects are kept", () => {
    const reg = new Registry().addFiles([new MemoryFile("zchanged.prog.abap", "WRITE 'before'."),
      new MemoryFile("zother.prog.abap", "WRITE 'other'.")]).parse();
    const syntax = (name: string) => new SyntaxLogic(reg, reg.getObject("PROG", name) as ABAPObject).run();
    const changed = syntax("ZCHANGED");
    const other = syntax("ZOTHER");

    reg.updateFile(new MemoryFile("zchanged.prog.abap", "WRITE 'after'."));
    reg.parse();
    expect(syntax("ZCHANGED")).to.not.equal(changed);
    expect(syntax("ZOTHER")).to.equal(other);
  });

  it("objects set dirty directly, findIssues() parses them again", () => {
    // like the CLI after applying quick fixes, it clears the syntax results this way
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", "moo boo"));
    const before = reg.findIssues().map(i => i.getKey());
    expect(before).to.include("parser_error");
    for (const obj of reg.getObjects()) {
      obj.setDirty();
    }
    expect(reg.findIssues().map(i => i.getKey())).to.deep.equal(before);
  });
});
