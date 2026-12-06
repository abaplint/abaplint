import {MemoryFile} from "../../../src/files/memory_file";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {Registry} from "../../../src/registry";
import {IRegistry} from "../../../src/_iregistry";

// a function group with two modules, one calling the other, and a report calling both
describe("Rename FUNC", () => {

  const module = (name: string) => `    <item>
     <FUNCNAME>${name}</FUNCNAME>
     <SHORT_TEXT>get</SHORT_TEXT>
     <EXPORT>
      <RSEXP>
       <PARAMETER>EV_VALUE</PARAMETER>
       <TYP>I</TYP>
      </RSEXP>
     </EXPORT>
    </item>`;

  const group = (modules: string[]) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>foo functions</AREAT>
   <INCLUDES>
    <SOBJ_NAME>LZFOOTOP</SOBJ_NAME>
    <SOBJ_NAME>SAPLZFOO</SOBJ_NAME>
   </INCLUDES>
   <FUNCTIONS>
${modules.map(module).join("\n")}
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;

  const body = (name: string, code: string) => `FUNCTION ${name}.
*"----------------------------------------------------------------------
*"*"Local Interface:
*"  EXPORTING
*"     REFERENCE(EV_VALUE) TYPE  I
*"----------------------------------------------------------------------
${code}
ENDFUNCTION.`;

  function build(): IRegistry {
    return new Registry().addFiles([
      new MemoryFile("src/zfoo.fugr.xml", group(["Z_FOO_GET", "Z_FOO_GETX", "/FOO/GET"])),
      new MemoryFile("src/zfoo.fugr.saplzfoo.abap", "INCLUDE lzfootop.\nINCLUDE lzfoouxx."),
      new MemoryFile("src/zfoo.fugr.lzfootop.abap", "FUNCTION-POOL zfoo."),
      new MemoryFile("src/zfoo.fugr.z_foo_get.abap", body("z_foo_get", "  ev_value = 1.")),
      new MemoryFile("src/zfoo.fugr.z_foo_getx.abap", body("z_foo_getx", `  CALL FUNCTION 'Z_FOO_GET'
    IMPORTING
      ev_value = ev_value.`)),
      new MemoryFile("src/zfoo.fugr.#foo#get.abap", body("/foo/get", "  ev_value = 2.")),
      new MemoryFile("src/zfoo_report.prog.abap", `REPORT zfoo_report.
DATA lv_value TYPE i.
DATA lv_name TYPE c LENGTH 30 VALUE 'Z_FOO_GET'.
CALL FUNCTION 'Z_FOO_GET'
  IMPORTING
    ev_value = lv_value.
CALL FUNCTION 'z_foo_get' DESTINATION 'NONE'
  IMPORTING
    ev_value = lv_value.
CALL FUNCTION \`Z_FOO_GET\` IN UPDATE TASK.
CALL FUNCTION 'Z_FOO_GETX'
  IMPORTING
    ev_value = lv_value.
CALL FUNCTION lv_name
  IMPORTING
    ev_value = lv_value.
CALL FUNCTION '/FOO/GET'
  IMPORTING
    ev_value = lv_value.`),
    ]).parse();
  }

  function raw(reg: IRegistry, filename: string): string {
    const file = reg.getFileByName(filename);
    expect(file, filename).to.not.equal(undefined);
    return file!.getRaw();
  }

  it("the module, its file and every CALL FUNCTION literal", () => {
    const reg = build();
    new Renamer(reg).rename("FUNC", "z_foo_get", "z_bar_read");

    const xml = raw(reg, "src/zfoo.fugr.xml");
    expect(xml).to.include("<FUNCNAME>Z_BAR_READ</FUNCNAME>");
    expect(xml).to.include("<FUNCNAME>Z_FOO_GETX</FUNCNAME>");
    expect(reg.getFileByName("src/zfoo.fugr.z_foo_get.abap")).to.equal(undefined);
    expect(raw(reg, "src/zfoo.fugr.z_bar_read.abap")).to.include("FUNCTION z_bar_read.");

    expect(raw(reg, "src/zfoo.fugr.z_foo_getx.abap")).to.include("CALL FUNCTION 'Z_BAR_READ'");
    const report = raw(reg, "src/zfoo_report.prog.abap");
    expect(report).to.include("CALL FUNCTION 'Z_BAR_READ'\n");
    expect(report).to.include("CALL FUNCTION 'z_bar_read' DESTINATION 'NONE'");
    expect(report).to.include("CALL FUNCTION `Z_BAR_READ` IN UPDATE TASK.");
    // another module whose name starts the same, a name in a variable
    expect(report).to.include("CALL FUNCTION 'Z_FOO_GETX'");
    expect(report).to.include("VALUE 'Z_FOO_GET'.");
    expect(report).to.include("CALL FUNCTION lv_name");
  });

  it("a namespaced module, the others keep no issue", () => {
    const reg = build();
    const renamer = new Renamer(reg);
    renamer.rename("FUNC", "/foo/get", "/bar/read");
    renamer.rename("FUNC", "z_foo_get", "z_bar_read");

    expect(raw(reg, "src/zfoo.fugr.xml")).to.include("<FUNCNAME>/BAR/READ</FUNCNAME>");
    expect(raw(reg, "src/zfoo.fugr.#bar#read.abap")).to.include("FUNCTION /bar/read.");
    expect(raw(reg, "src/zfoo_report.prog.abap")).to.include("CALL FUNCTION '/BAR/READ'");
    expect(reg.getObjectCount().normal).to.equal(2);
    const issues = reg.findIssues().filter(i => i.getKey() === "parser_error" || i.getKey() === "check_syntax");
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("a module name over 30 characters is not allowed", () => {
    const reg = build();
    expect(() => new Renamer(reg).rename("FUNC", "z_foo_get", "z_a_module_name_of_31_charactrs")).to.throw("Name not allowed");
  });

});
