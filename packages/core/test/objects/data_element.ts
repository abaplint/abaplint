import {expect} from "chai";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {DataElement} from "../../src/objects";
import {
  CharacterType,
  DataReference,
  DecFloat16Type,
  DecFloat34Type,
  FloatType,
  HexType,
  NumericType,
  ObjectReferenceType,
  PackedType,
  StringType,
  UnknownType,
  VoidType,
} from "../../src/abap/types/basic";

function affDataElement(dataTypeInformation: object): string {
  return JSON.stringify({
    formatVersion: "1",
    header: {
      description: "AFF data element",
      originalLanguage: "en",
    },
    dataTypeInformation,
  });
}

function packed(type: "DOMA" | "DTEL", length: string, decimals?: string, datatype = "DEC"): MemoryFile {
  const structure = type === "DOMA" ? "DD01V" : "DD04V";
  const content = (type === "DOMA" ? "<DOMNAME>ZLONG</DOMNAME>" : "<ROLLNAME>ZLONG</ROLLNAME><DOMNAME>ZLONG</DOMNAME><REFKIND>D</REFKIND>")
    + `<DATATYPE>${datatype}</DATATYPE><LENG>${length}</LENG>`
    + (decimals === undefined ? "" : `<DECIMALS>${decimals}</DECIMALS>`);
  return new MemoryFile(`zlong.${type.toLowerCase()}.xml`, `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_${type}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values><${structure}>${content}</${structure}></asx:values>
 </asx:abap>
</abapGit>`);
}

describe("Data element, decimals of the domain", () => {
  const tests = [
    {name: "only in the data element", doma: packed("DOMA", "000021"), dtel: packed("DTEL", "000021", "000007"), decimals: 7},
    {name: "only in the domain", doma: packed("DOMA", "000021", "000007"), dtel: packed("DTEL", "000021"), decimals: 7},
    {name: "different, the domain counts", doma: packed("DOMA", "000021", "000003"), dtel: packed("DTEL", "000021", "000007"), decimals: 3},
    {name: "zero in the domain", doma: packed("DOMA", "000021", "000000"), dtel: packed("DTEL", "000021", "000007"), decimals: 0},
    {name: "in none", doma: packed("DOMA", "000021"), dtel: packed("DTEL", "000021"), decimals: 0},
    {name: "another length", doma: packed("DOMA", "000021"), dtel: packed("DTEL", "000015", "000002"), decimals: 0},
    {name: "another type", doma: packed("DOMA", "000021"), dtel: packed("DTEL", "000021", "000007", "QUAN"), decimals: 0},
  ];
  for (const test of tests) {
    it(test.name, () => {
      const reg = new Registry().addFiles([test.doma, test.dtel]).parse();
      const type = (reg.getObject("DTEL", "ZLONG") as DataElement).parseType(reg);
      expect(type).to.be.instanceof(PackedType);
      expect((type as PackedType).getLength()).to.equal(11);
      expect((type as PackedType).getDecimals()).to.equal(test.decimals);
    });
  }

  it("TIMESTAMP = ISO, decimals only in the data element", () => {
    const prog = new MemoryFile("zfoo.prog.abap", `REPORT zfoo.
DATA val TYPE zlong.
WRITE |{ val TIMESTAMP = ISO }|.`);
    const issues = new Registry().addFiles([packed("DOMA", "000021"), packed("DTEL", "000021", "000007"), prog]).findIssues()
      .filter(i => i.getKey() === "check_syntax");
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });
});

describe("Data element, parse main xml", () => {

  it("CharacterType", async () => {
    const xml = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDDIC</ROLLNAME>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000002</LENG>
    <OUTPUTLEN>000002</OUTPUTLEN>
    <DDTEXT>testing</DDTEXT>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry().addFile(new MemoryFile("zddic.dtel.xml", xml));
    await reg.parseAsync();
    const dtel = reg.getFirstObject()! as DataElement;
    const type = dtel.parseType(reg);
    expect(type).to.be.instanceof(CharacterType);
    expect(dtel.getDescription()).to.equal("testing");
  });

  it("HexType", async () => {
    const xml = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZAGS_ADLER32</ROLLNAME>
    <DATATYPE>RAW</DATATYPE>
    <LENG>000004</LENG>
    <OUTPUTLEN>000008</OUTPUTLEN>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry().addFile(new MemoryFile("zags_adler32.dtel.xml", xml));
    await reg.parseAsync();
    const dtel = reg.getFirstObject()! as DataElement;
    const type = dtel.parseType(reg);
    expect(type).to.be.instanceof(HexType);
  });

  it("parser error", async () => {
    const xml = `sdfsdf`;
    const reg = new Registry().addFile(new MemoryFile("zddic.dtel.xml", xml));
    await reg.parseAsync();
    const dtel = reg.getFirstObject()! as DataElement;
    const type = dtel.parseType(reg);
    expect(type).to.be.instanceof(UnknownType);
  });

  it("parser error, valid xml", async () => {
    const xml = `<foo></bar>`;
    const reg = new Registry().addFile(new MemoryFile("zddic.dtel.xml", xml));
    await reg.parseAsync();
    const dtel = reg.getFirstObject()! as DataElement;
    const type = dtel.parseType(reg);
    expect(type).to.be.instanceof(UnknownType);
  });

  it("Reference to domain", async () => {
    const dtelxml = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DOMNAME>ZDOMA</DOMNAME>
    <DTELMASTER>E</DTELMASTER>
    <REFKIND>D</REFKIND>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const domaxml = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>ZDOMA</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000006</LENG>
    <OUTPUTLEN>000006</OUTPUTLEN>
    <LOWERCASE>X</LOWERCASE>
    <DDTEXT>Type</DDTEXT>
   </DD01V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("zdtel.dtel.xml", dtelxml));
    reg.addFile(new MemoryFile("zdoma.doma.xml", domaxml));

    await reg.parseAsync();
    const dtel = reg.getFirstObject()! as DataElement;
    const type = dtel.parseType(reg);
    expect(type).to.be.instanceof(CharacterType);
    expect(type.getQualifiedName()).to.equal("ZDTEL");
    expect(type.getDDICName()).to.equal("ZDTEL");
    expect(dtel.getDataType(reg)).to.equal("CHAR");
    expect(dtel.getLength(reg)).to.equal(6);
    expect(dtel.getDecimals(reg)).to.equal(undefined);
    expect(dtel.getLength()).to.equal(undefined);
  });

  it("Reference to domain, outside namespace, expect void", async () => {
    const dtelxml = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DOMNAME>OUTSIDE_NAMESPACE</DOMNAME>
    <DTELMASTER>E</DTELMASTER>
    <REFKIND>D</REFKIND>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("zdtel.dtel.xml", dtelxml));

    await reg.parseAsync();
    const dtel = reg.getFirstObject()! as DataElement;
    const type = dtel.parseType(reg);
    expect(type).to.be.instanceof(VoidType);
  });

  it("String", async () => {
    const dtelxml = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DTELMASTER>E</DTELMASTER>
    <DATATYPE>STRG</DATATYPE>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("zdtel.dtel.xml", dtelxml));

    await reg.parseAsync();
    const dtel = reg.getFirstObject()! as DataElement;
    const type = dtel.parseType(reg);
    expect(type).to.be.instanceof(StringType);
  });

  it("Packed", async () => {
    const dtelxml = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DATATYPE>DEC</DATATYPE>
    <LENG>000005</LENG>
    <DECIMALS>000002</DECIMALS>
    <OUTPUTLEN>000006</OUTPUTLEN>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("zdtel.dtel.xml", dtelxml));

    await reg.parseAsync();
    const dtel = reg.getFirstObject()! as DataElement;
    const type = dtel.parseType(reg);
    expect(type).to.be.instanceof(PackedType);
    expect(dtel.getLength(reg)).to.equal(5);
    expect(dtel.getDecimals(reg)).to.equal(2);
  });

  it("FLTP", async () => {
    const dtelxml = `
    <?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <DD04V>
        <ROLLNAME>ZEXCEL_STYLE_COLOR_TINT</ROLLNAME>
        <DDLANGUAGE>E</DDLANGUAGE>
        <HEADLEN>22</HEADLEN>
        <SCRLEN1>10</SCRLEN1>
        <SCRLEN2>15</SCRLEN2>
        <SCRLEN3>20</SCRLEN3>
        <DDTEXT>Tint</DDTEXT>
        <REPTEXT>Tint</REPTEXT>
        <SCRTEXT_S>Tint</SCRTEXT_S>
        <SCRTEXT_M>Tint</SCRTEXT_M>
        <SCRTEXT_L>Tint</SCRTEXT_L>
        <DTELMASTER>E</DTELMASTER>
        <DATATYPE>FLTP</DATATYPE>
        <LENG>000016</LENG>
        <DECIMALS>000016</DECIMALS>
        <OUTPUTLEN>000022</OUTPUTLEN>
       </DD04V>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("zexcel_style_color_tint.dtel.xml", dtelxml));

    await reg.parseAsync();
    const dtel = reg.getFirstObject()! as DataElement;
    const type = dtel.parseType(reg);
    expect(type).to.be.instanceof(FloatType);
  });

  function builtInDataElement(name: string, dataType: string, length: number): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>${dataType}</DATATYPE>
    <LENG>${String(length).padStart(6, "0")}</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
  }

  it("ACCP, n LENGTH 6", async () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zaccp.dtel.xml", builtInDataElement("ZACCP", "ACCP", 6)));
    await reg.parseAsync();
    const type = (reg.getFirstObject()! as DataElement).parseType(reg);
    expect(type).to.be.instanceof(NumericType);
    expect((type as NumericType).getLength()).to.equal(6);
  });

  it("ACCP, passed to a CHANGING parameter typed n", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS n CHANGING val TYPE n.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD n.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA ac TYPE zaccp.
  lcl=>n( CHANGING val = ac ).`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("zaccp.dtel.xml", builtInDataElement("ZACCP", "ACCP", 6)));
    reg.addFile(new MemoryFile("zaccp.prog.abap", abap));
    await reg.parseAsync();
    const issues = reg.findIssues().filter(i => i.getKey() === "check_syntax");
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  const floatTypes: [string, number, any][] = [
    ["FLTP", 16, FloatType],
    ["DECFLOAT16", 16, DecFloat16Type],
    ["D16N", 16, DecFloat16Type],
    ["D16R", 16, DecFloat16Type],
    ["DF16_RAW", 16, DecFloat16Type],
    ["D16D", 16, DecFloat16Type],
    ["DF16_DEC", 16, DecFloat16Type],
    ["DECFLOAT34", 34, DecFloat34Type],
    ["D34N", 34, DecFloat34Type],
    ["D34R", 34, DecFloat34Type],
    ["DF34_RAW", 34, DecFloat34Type],
    ["D34D", 31, DecFloat34Type],
    ["DF34_DEC", 31, DecFloat34Type]];
  for (const [dataType, length, clas] of floatTypes) {
    it(dataType + ", built-in type " + new clas().toABAP(), async () => {
      const reg = new Registry();
      reg.addFile(new MemoryFile("zfloat.dtel.xml", builtInDataElement("ZFLOAT", dataType, length)));
      await reg.parseAsync();
      const type = (reg.getFirstObject()! as DataElement).parseType(reg);
      expect(type).to.be.instanceof(clas);
      expect(type.getQualifiedName()).to.equal("ZFLOAT");
      expect(type.getDDICName()).to.equal("ZFLOAT");
    });
  }

  it("AFF reference to predefined type", async () => {
    const json = affDataElement({
      category: "referenceToPredefinedType",
      predefinedType: {
        dataType: "CHAR",
        length: 3,
      },
    });
    const reg = new Registry().addFile(new MemoryFile("zref.dtel.json", json));

    await reg.parseAsync();
    const dtel = reg.getFirstObject() as DataElement;
    const type = dtel.parseType(reg);

    expect(type).to.be.instanceof(DataReference);
    expect((type as DataReference).getType()).to.be.instanceof(CharacterType);
    expect(dtel.getLength(reg)).to.equal(3);
    expect(dtel.getDecimals(reg)).to.equal(undefined);
  });

  it("AFF reference to Dictionary type", async () => {
    const target = affDataElement({
      category: "predefinedType",
      predefinedType: {
        dataType: "CHAR",
        length: 3,
      },
    });
    const reference = affDataElement({
      category: "referenceDictionaryType",
      typeName: "ZTARGET",
    });
    const reg = new Registry();
    reg.addFile(new MemoryFile("zref.dtel.json", reference));
    reg.addFile(new MemoryFile("ztarget.dtel.json", target));

    await reg.parseAsync();
    const type = (reg.getObject("DTEL", "ZREF") as DataElement).parseType(reg);

    expect(type).to.be.instanceof(DataReference);
    expect((type as DataReference).getType()).to.be.instanceof(CharacterType);
  });

  it("AFF reference to class or interface type", async () => {
    const json = affDataElement({
      category: "referenceClasIntType",
      typeName: "ZIF_TARGET",
    });
    const reg = new Registry();
    reg.addFile(new MemoryFile("zref.dtel.json", json));
    reg.addFile(new MemoryFile("zif_target.intf.abap", "INTERFACE zif_target PUBLIC. ENDINTERFACE."));

    await reg.parseAsync();
    const type = (reg.getObject("DTEL", "ZREF") as DataElement).parseType(reg);

    expect(type).to.be.instanceof(ObjectReferenceType);
  });

});
