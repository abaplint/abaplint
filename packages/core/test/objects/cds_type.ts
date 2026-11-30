import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {CDSType} from "../../src/objects";
import {DDIC} from "../../src/ddic";
import {CharacterType, IntegerType, UnknownType, VoidType} from "../../src/abap/types/basic";

const dataElement = new MemoryFile("zdtel.dtel.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDTEL</ROLLNAME>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000007</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`);

async function parse(types: {[name: string]: string}, extra: MemoryFile[] = []) {
  const files = Object.entries(types).map(([name, source]) => new MemoryFile(name + ".drty.acds", source));
  const reg = new Registry().addFiles([...files, ...extra]);
  await reg.parseAsync();
  const get = (name: string) => reg.getObject("DRTY", name) as CDSType;
  return {reg, get};
}

describe("Object: DRTY - CDS Type", () => {

  it("simple type with a built-in type, named after the simple type", async () => {
    const {reg, get} = await parse({zsimple: `@EndUserText.label: 'Simple'
define type zsimple : abap.char( 10 );`});
    expect(get("ZSIMPLE").hasParserError()).to.equal(false);
    const type = get("ZSIMPLE").parseType(reg);
    expect(type).to.be.instanceOf(CharacterType);
    expect((type as CharacterType).getLength()).to.equal(10);
    expect(type.getQualifiedName()).to.equal("ZSIMPLE");
  });

  it("simple type with a data element", async () => {
    const {reg, get} = await parse({zsimple: `define type zsimple : zdtel`}, [dataElement]);
    const type = get("ZSIMPLE").parseType(reg);
    expect(type).to.be.instanceOf(CharacterType);
    expect((type as CharacterType).getLength()).to.equal(7);
    expect(type.getQualifiedName()).to.equal("ZSIMPLE");
    expect(type.getDDICName()).to.equal(undefined);
    expect(reg.getDDICReferences().listUsing(get("ZSIMPLE")).map(u => u.object?.getName())).to.deep.equal(["ZDTEL"]);
  });

  it("simple type with another simple type, namespaced", async () => {
    const {reg, get} = await parse({
      "(dmo)base": `define type /DMO/Base : abap.int4`,
      "(dmo)stack": `define type /DMO/Stack : /DMO/Base`,
    });
    const type = get("/DMO/STACK").parseType(reg);
    expect(type).to.be.instanceOf(IntegerType);
    expect(type.getQualifiedName()).to.equal("/DMO/STACK");
    expect(get("/DMO/BASE").parseType(reg).getQualifiedName()).to.equal("/DMO/BASE");
    expect(reg.getDDICReferences().listUsing(get("/DMO/STACK")).map(u => u.object?.getName())).to.deep.equal(["/DMO/BASE"]);
  });

  it("simple type with a missing type", async () => {
    const {reg, get} = await parse({zsimple: `define type zsimple : zmissing`});
    expect(get("ZSIMPLE").parseType(reg)).to.be.instanceOf(UnknownType);
  });

  it("simple types typed by each other", async () => {
    const {reg, get} = await parse({
      zself: `define type zself : zself`,
      zone: `define type zone : ztwo`,
      ztwo: `define type ztwo : zone`,
    });
    expect(get("ZSELF").parseType(reg)).to.be.instanceOf(UnknownType);
    expect(get("ZONE").parseType(reg)).to.be.instanceOf(UnknownType);
    expect(get("ZTWO").parseType(reg)).to.be.instanceOf(UnknownType);
  });

  it("enumerated types are void, also when stacked", async () => {
    const {reg, get} = await parse({
      zenum: `@EndUserText.label: 'Days'
define type zenum : abap.char( 1 ) enum
{
  @EndUserText.label: 'Monday'
  MON = initial;
  TUE = 'T';
}`,
      zstack: `define type zstack : zenum;`,
    });
    expect(get("ZENUM").hasParserError()).to.equal(false);
    expect(get("ZENUM").parseType(reg)).to.be.instanceOf(VoidType);
    expect(get("ZSTACK").parseType(reg)).to.be.instanceOf(VoidType);
  });

  it("parser error", async () => {
    const {reg, get} = await parse({zsimple: `define type zsimple`});
    expect(get("ZSIMPLE").hasParserError()).to.equal(true);
    expect(get("ZSIMPLE").parseType(reg)).to.be.instanceOf(UnknownType);
  });

  it("a view is no CDS type", async () => {
    const {reg, get} = await parse({zsimple: `define view entity zsimple as select from t000 { key mandt }`});
    expect(get("ZSIMPLE").hasParserError()).to.equal(true);
    expect(get("ZSIMPLE").parseType(reg)).to.be.instanceOf(UnknownType);
  });

  it("changed source", async () => {
    const {reg, get} = await parse({zsimple: `define type zsimple : abap.char(2)`});
    expect((get("ZSIMPLE").parseType(reg) as CharacterType).getLength()).to.equal(2);
    reg.updateFile(new MemoryFile("zsimple.drty.acds", `define type zsimple`));
    expect(get("ZSIMPLE").hasParserError()).to.equal(true);
    reg.updateFile(new MemoryFile("zsimple.drty.acds", `define type zsimple : abap.int4`));
    expect(get("ZSIMPLE").hasParserError()).to.equal(false);
    expect(get("ZSIMPLE").parseType(reg)).to.be.instanceOf(IntegerType);
  });

  it("DDIC lookups", async () => {
    const {reg} = await parse({zsimple: `define type zsimple : abap.int4`}, [dataElement]);
    const ddic = new DDIC(reg);
    expect(ddic.lookupNoVoid("ZSIMPLE")?.type).to.be.instanceOf(IntegerType);
    expect(ddic.lookupCDSType("ZSIMPLE")?.type).to.be.instanceOf(IntegerType);
    expect(ddic.lookupCDSType("ZDTEL")).to.equal(undefined);
  });

});
