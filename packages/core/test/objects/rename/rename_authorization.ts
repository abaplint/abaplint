import {MemoryFile} from "../../../src/files/memory_file";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {Registry} from "../../../src/registry";
import {IRegistry} from "../../../src/_iregistry";

// an authorization object with one field of its own, and a class that checks it
describe("Rename SUSO, AUTH", () => {

  const wrap = (serializer: string, values: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_${serializer}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
${values}
  </asx:values>
 </asx:abap>
</abapGit>`;

  const suso = wrap("SUSO", `   <TOBJ>
    <OBJCT>ZFOO_OBJ</OBJCT>
    <FIEL1>ACTVT</FIEL1>
    <FIEL2>ZFOO_FLD</FIEL2>
    <OCLSS>AAAB</OCLSS>
   </TOBJ>
   <TOBJT>
    <LANGU>E</LANGU>
    <OBJECT>ZFOO_OBJ</OBJECT>
    <TTEXT>foo authorizations</TTEXT>
   </TOBJT>
   <TOBJVORFLG>
    <OBJCT>ZFOO_OBJ</OBJCT>
   </TOBJVORFLG>
   <TACTZ>
    <TACTZ>
     <BROBJ>ZFOO_OBJ</BROBJ>
     <ACTVT>03</ACTVT>
    </TACTZ>
   </TACTZ>`);

  const auth = wrap("AUTH", `   <AUTHX>
    <FIELDNAME>ZFOO_FLD</FIELDNAME>
    <ROLLNAME>CHAR10</ROLLNAME>
   </AUTHX>`);

  const clas = `CLASS zcl_foo_check DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS check IMPORTING iv_key TYPE string.
ENDCLASS.
CLASS zcl_foo_check IMPLEMENTATION.
  METHOD check.
    DATA lv_object TYPE c LENGTH 10 VALUE 'ZFOO_OBJ'.
    AUTHORITY-CHECK OBJECT 'ZFOO_OBJ'
                    ID 'ACTVT' FIELD '03'
                    ID 'ZFOO_FLD' FIELD iv_key.
    AUTHORITY-CHECK OBJECT 'zfoo_obj' ID 'ZFOO_FLD' DUMMY.
    AUTHORITY-CHECK OBJECT 'ZFOO_OBJ2' ID 'ZFOO_FLD2' DUMMY.
    AUTHORITY-CHECK OBJECT lv_object ID 'ACTVT' FIELD 'ZFOO_FLD'.
  ENDMETHOD.
ENDCLASS.`;

  function build(): IRegistry {
    return new Registry().addFiles([
      new MemoryFile("src/zfoo_obj.suso.xml", suso),
      new MemoryFile("src/zfoo_fld.auth.xml", auth),
      new MemoryFile("src/zcl_foo_check.clas.abap", clas),
    ]).parse();
  }

  function raw(reg: IRegistry, filename: string): string {
    const file = reg.getFileByName(filename);
    expect(file, filename).to.not.equal(undefined);
    return file!.getRaw();
  }

  it("SUSO, the object and the AUTHORITY-CHECK OBJECT literals", () => {
    const reg = build();
    new Renamer(reg).rename("SUSO", "zfoo_obj", "zbar_obj");

    const obj = raw(reg, "src/zbar_obj.suso.xml");
    expect(obj).to.include("<OBJCT>ZBAR_OBJ</OBJCT>");
    expect(obj).to.include("<OBJECT>ZBAR_OBJ</OBJECT>");
    expect(obj).to.include("<BROBJ>ZBAR_OBJ</BROBJ>");
    expect(obj).to.not.include("ZFOO_OBJ");

    const code = raw(reg, "src/zcl_foo_check.clas.abap");
    expect(code).to.include("AUTHORITY-CHECK OBJECT 'ZBAR_OBJ'\n");
    expect(code).to.include("AUTHORITY-CHECK OBJECT 'ZBAR_OBJ' ID 'ZFOO_FLD' DUMMY.");
    // another object whose name starts the same, and a variable with the name as value
    expect(code).to.include("AUTHORITY-CHECK OBJECT 'ZFOO_OBJ2'");
    expect(code).to.include("VALUE 'ZFOO_OBJ'.");
  });

  it("AUTH, the field, the objects that list it and the ID literals", () => {
    const reg = build();
    new Renamer(reg).rename("AUTH", "zfoo_fld", "zbar_fld");

    expect(raw(reg, "src/zbar_fld.auth.xml")).to.include("<FIELDNAME>ZBAR_FLD</FIELDNAME>");
    const obj = raw(reg, "src/zfoo_obj.suso.xml");
    expect(obj).to.include("<FIEL2>ZBAR_FLD</FIEL2>");
    expect(obj).to.include("<FIEL1>ACTVT</FIEL1>");

    const code = raw(reg, "src/zcl_foo_check.clas.abap");
    expect(code).to.include("ID 'ZBAR_FLD' FIELD iv_key.");
    expect(code).to.include("AUTHORITY-CHECK OBJECT 'zfoo_obj' ID 'ZBAR_FLD' DUMMY.");
    expect(code).to.include("ID 'ZFOO_FLD2' DUMMY.");
    // a FIELD value is not a field name
    expect(code).to.include("FIELD 'ZFOO_FLD'.");
  });

  it("both, the class keeps no issue", () => {
    const reg = build();
    const renamer = new Renamer(reg);
    renamer.rename("SUSO", "zfoo_obj", "zbar_obj");
    renamer.rename("AUTH", "zfoo_fld", "zbar_fld");

    expect(reg.getObjectCount().normal).to.equal(3);
    const issues = reg.findIssues().filter(i => i.getKey() === "parser_error" || i.getKey() === "check_syntax");
    expect(issues.length).to.equal(0);
  });

});
