import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {FunctionGroup} from "../../../src/objects";
import {getABAPObjects} from "../../get_abap";

const fugrXml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>test</AREAT>
   <INCLUDES>
    <SOBJ_NAME>SAPLZFOO</SOBJ_NAME>
   </INCLUDES>
   <FUNCTIONS>
    <item>
     <FUNCNAME>Z_SOMETHING</FUNCNAME>
     <SHORT_TEXT>test</SHORT_TEXT>
     <EXCEPTION>
      <RSEXC><EXCEPTION>01</EXCEPTION></RSEXC>
      <RSEXC><EXCEPTION>99</EXCEPTION></RSEXC>
     </EXCEPTION>
    </item>
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;

function buildRegistry(files: {filename: string, contents: string}[]): Registry {
  const reg = new Registry();
  for (const f of files) {
    reg.addFile(new MemoryFile(f.filename, f.contents));
  }
  reg.parse();
  return reg;
}

function run(files: {filename: string, contents: string}[]): string[] {
  const reg = buildRegistry(files);
  const ret: string[] = [];
  for (const obj of getABAPObjects(reg)) {
    for (const file of obj.getABAPFiles()) {
      if (file.getStructure() === undefined) {
        throw new Error("parser error");
      }
    }
    ret.push(...new SyntaxLogic(reg, obj).run().issues.map(i => i.getMessage()));
  }
  return ret;
}

function fugr(body: string) {
  return [
    {filename: "zfoo.fugr.xml", contents: fugrXml},
    {filename: "zfoo.fugr.saplzfoo.abap", contents: "FUNCTION-POOL zfoo."},
    {filename: "zfoo.fugr.z_something.abap", contents: body},
  ];
}

// classic function modules can have exceptions named by a number, the interface defines "01", "99", ...
describe("syntax.ts, numeric exception names", () => {

  it("CALL FUNCTION EXCEPTIONS with numeric names", () => {
    expect(run([{filename: "zfoobar.prog.abap", contents: `
REPORT ztest.
CALL FUNCTION 'Z_SOMETHING'
  EXCEPTIONS
    99     = 1
    01     = 2
    OTHERS = 3.`}])).to.deep.equal([]);
  });

  it("error, numeric exception name supplied twice", () => {
    expect(run([{filename: "zfoobar.prog.abap", contents: `
REPORT ztest.
CALL FUNCTION 'Z_SOMETHING'
  EXCEPTIONS
    01     = 1
    01     = 2.`}])).to.deep.equal([`Exception "01" is supplied more than once`]);
  });

  it("RAISE and MESSAGE RAISING with numeric names in a FORM", () => {
    expect(run([{filename: "zfoobar.prog.abap", contents: `
REPORT ztest.
FORM foo.
  RAISE 01.
ENDFORM.
FORM bar.
  MESSAGE e001(zz) RAISING 99.
ENDFORM.`}])).to.deep.equal([]);
  });

  it("function module interface keeps the numeric names, the leading zero included", () => {
    const reg = buildRegistry(fugr("FUNCTION z_something.\nENDFUNCTION."));
    const group = reg.getFirstObject() as FunctionGroup;
    expect(group.getModule("Z_SOMETHING")?.getExceptions()).to.deep.equal(["01", "99"]);
  });

  it("RAISE and MESSAGE RAISING in the function module, and a call of it", () => {
    expect(run([...fugr(`FUNCTION z_something.
  IF sy-subrc = 0.
    RAISE 01.
  ENDIF.
  MESSAGE e001(zz) RAISING 99.
ENDFUNCTION.`), {filename: "zfoobar.prog.abap", contents: `
REPORT ztest.
CALL FUNCTION 'Z_SOMETHING'
  EXCEPTIONS
    01     = 1
    99     = 2
    OTHERS = 3.`}])).to.deep.equal([]);
  });

});
