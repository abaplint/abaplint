import {MemoryFile} from "../../../src/files/memory_file";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {Registry} from "../../../src/registry";
import {IRegistry} from "../../../src/_iregistry";

// a business catalog of ABAP Cloud and the assignment of an IAM app to it, as serialized by abapGit
describe("Rename SIA1, SIA7", () => {

  const wrap = (serializer: string, values: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_${serializer}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
${values}
  </asx:values>
 </asx:abap>
</abapGit>`;

  const sia1 = wrap("SIA1", `   <SIA1>
    <MAIN_OBJECT>
     <DESCRIPTION>foo catalog</DESCRIPTION>
     <LANGUAGE>EN</LANGUAGE>
     <ABAP_LANGU_VERSION>5</ABAP_LANGU_VERSION>
    </MAIN_OBJECT>
    <BU_CATALOG_ID>ZFOO_BC</BU_CATALOG_ID>
    <BU_CATALOG_TYPE>A</BU_CATALOG_TYPE>
    <CATALOG_ID>ZFOO_BC</CATALOG_ID>
    <AGR_NAME>ZFOO_BC</AGR_NAME>
    <ABAP_LANGUAGE_VERSION>5</ABAP_LANGUAGE_VERSION>
    <PUBLISH_STATUS>p</PUBLISH_STATUS>
   </SIA1>`);

  const sia7 = wrap("SIA7", `   <SIA7>
    <METADATA>
     <NAME>ZFOO_BC_0001</NAME>
     <ABAP_LANGU_VERSION>5</ABAP_LANGU_VERSION>
    </METADATA>
    <CONTENT>
     <BU_CATALOG_APP_ID>ZFOO_BC_0001</BU_CATALOG_APP_ID>
     <BU_CATALOG_ID>ZFOO_BC</BU_CATALOG_ID>
     <APP_ID>ZFOO_IAM_EXT</APP_ID>
     <ROLE_CHANGE>A</ROLE_CHANGE>
     <CHIP_ID>X-SAP-UI2-PAGE:X-SAP-UI2-CATALOGPAGE:ZFOO_BC:3JIMWA6FN0TBYQ84PH7OK0FF4</CHIP_ID>
     <ABAP_LANGUAGE_VERSION>5</ABAP_LANGUAGE_VERSION>
    </CONTENT>
   </SIA7>`);

  // an assignment to another catalog, whose name starts like the renamed one
  const other = wrap("SIA7", `   <SIA7>
    <METADATA>
     <NAME>ZFOO_BC2_0001</NAME>
     <ABAP_LANGU_VERSION>5</ABAP_LANGU_VERSION>
    </METADATA>
    <CONTENT>
     <BU_CATALOG_APP_ID>ZFOO_BC2_0001</BU_CATALOG_APP_ID>
     <BU_CATALOG_ID>ZFOO_BC2</BU_CATALOG_ID>
     <APP_ID>ZFOO_IAM_EXT</APP_ID>
     <CHIP_ID>X-SAP-UI2-PAGE:X-SAP-UI2-CATALOGPAGE:ZFOO_BC2:4KJNXB7GO1UCZR95QI8PL1GG5</CHIP_ID>
    </CONTENT>
   </SIA7>`);

  function build(): IRegistry {
    return new Registry().addFiles([
      new MemoryFile("src/zfoo_bc.sia1.xml", sia1),
      new MemoryFile("src/zfoo_bc_0001.sia7.xml", sia7),
      new MemoryFile("src/zfoo_bc2_0001.sia7.xml", other),
    ]).parse();
  }

  function raw(reg: IRegistry, filename: string): string {
    const file = reg.getFileByName(filename);
    expect(file, filename).to.not.equal(undefined);
    return file!.getRaw();
  }

  it("SIA1, the catalog and its app assignments", () => {
    const reg = build();
    new Renamer(reg).rename("SIA1", "zfoo_bc", "zbar_bc");

    const catalog = raw(reg, "src/zbar_bc.sia1.xml");
    expect(catalog).to.include("<BU_CATALOG_ID>ZBAR_BC</BU_CATALOG_ID>");
    expect(catalog).to.include("<CATALOG_ID>ZBAR_BC</CATALOG_ID>");
    expect(catalog).to.include("<AGR_NAME>ZBAR_BC</AGR_NAME>");

    const assignment = raw(reg, "src/zfoo_bc_0001.sia7.xml");
    expect(assignment).to.include("<BU_CATALOG_ID>ZBAR_BC</BU_CATALOG_ID>");
    expect(assignment).to.include("<CHIP_ID>X-SAP-UI2-PAGE:X-SAP-UI2-CATALOGPAGE:ZBAR_BC:3JIMWA6FN0TBYQ84PH7OK0FF4</CHIP_ID>");
    expect(assignment).to.include("<NAME>ZFOO_BC_0001</NAME>");
  });

  it("SIA1, an assignment to another catalog is left as it is", () => {
    const reg = build();
    new Renamer(reg).rename("SIA1", "zfoo_bc", "zbar_bc");

    expect(raw(reg, "src/zfoo_bc2_0001.sia7.xml")).to.equal(other);
  });

  it("SIA7, the assignment itself", () => {
    const reg = build();
    new Renamer(reg).rename("SIA7", "zfoo_bc_0001", "zbar_bc_0001");

    const assignment = raw(reg, "src/zbar_bc_0001.sia7.xml");
    expect(assignment).to.include("<NAME>ZBAR_BC_0001</NAME>");
    expect(assignment).to.include("<BU_CATALOG_APP_ID>ZBAR_BC_0001</BU_CATALOG_APP_ID>");
    expect(assignment).to.include("<BU_CATALOG_ID>ZFOO_BC</BU_CATALOG_ID>");
  });

  it("both, nothing is left of the old name", () => {
    const reg = build();
    const renamer = new Renamer(reg);
    renamer.rename("SIA1", "zfoo_bc", "zbar_bc");
    renamer.rename("SIA7", "zfoo_bc_0001", "zbar_bc_0001");

    expect(reg.getObjectCount().normal).to.equal(3);
    for (const name of ["src/zbar_bc.sia1.xml", "src/zbar_bc_0001.sia7.xml"]) {
      // the description is free text, and the app is an object of its own
      const content = raw(reg, name)
        .replace(/<DESCRIPTION>.*<\/DESCRIPTION>/, "")
        .replace(/<APP_ID>.*<\/APP_ID>/, "");
      expect(content.toUpperCase(), name).to.not.include("FOO");
    }
  });

});
