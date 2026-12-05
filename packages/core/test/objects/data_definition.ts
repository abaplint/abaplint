import {expect} from "chai";
import {DDIC} from "../../src/ddic";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {DataDefinition} from "../../src/objects";
import {
  CharacterType, DateType, FloatingPointType, IntegerType, PackedType, StringType, StructureType, UnknownType,
  UTCLongType, VoidType,
} from "../../src/abap/types/basic";

describe("Object: DDLS - Data Definition", () => {

  it("Get view name", async () => {
    const xml = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DDLS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DDLS>
    <DDLNAME>ZAG_UNIT_TEST</DDLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>Hello World</DDTEXT>
    <SOURCE_TYPE>V</SOURCE_TYPE>
   </DDLS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const source = `
@AbapCatalog.sqlViewName: 'ZAG_UNIT_TEST_V'
@AbapCatalog.compiler.compareFilter: true
@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'Hello World,.:'
define view ZAG_UNIT_TEST
  as select from tadir
{
  pgmid,
  object,
  obj_name
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zag_unit_test.ddls.xml", xml),
      new MemoryFile("zag_unit_test.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    expect(ddls.getSQLViewName()).to.equal("ZAG_UNIT_TEST_V");

    const type = ddls.parseType(reg);
    expect(type).to.be.instanceof(StructureType);
    if (type instanceof StructureType) {
      expect(type.getComponents().length).to.equal(3);
    }
    expect(ddls.getDescription()).to.equal("Hello World,.:");
  });

  describe("SQL view name annotations", () => {
    const cases = [
      {name: "line comment before annotation", annotations: "// @AbapCatalog.sqlViewName: 'ZBAD'\n@AbapCatalog.sqlViewName: 'ZGOOD'", expected: "ZGOOD"},
      {name: "block comment before annotation", annotations: "/* @AbapCatalog.sqlViewName: 'ZBAD' */\n@AbapCatalog.sqlViewName: 'ZGOOD'", expected: "ZGOOD"},
      {name: "line comment only", annotations: "// @AbapCatalog.sqlViewName: 'ZBAD'", expected: undefined},
      {name: "block comment only", annotations: "/* @AbapCatalog.sqlViewName: 'ZBAD' */", expected: undefined},
      {name: "dash comment before annotation", annotations: "-- @AbapCatalog.sqlViewName: 'ZBAD'\n@AbapCatalog.sqlViewName: 'ZGOOD'", expected: "ZGOOD"},
      {name: "annotation-like label", annotations: "@EndUserText.label: '@AbapCatalog.sqlViewName: ''ZBAD'''", expected: undefined},
      {name: "first annotation wins", annotations: "@AbapCatalog.sqlViewName: 'ZFIRST'\n@AbapCatalog.sqlViewName: 'ZSECOND'", expected: "ZFIRST"},
      {name: "no annotation", annotations: "", expected: undefined},
      {name: "no space after colon", annotations: "@AbapCatalog.sqlViewName:'ZGOOD'", expected: "ZGOOD"},
      {name: "whitespace around colon", annotations: "@AbapCatalog.sqlViewName \t:\n  'ZGOOD'", expected: "ZGOOD"},
      {name: "comment inside annotation", annotations: "@AbapCatalog.sqlViewName: /* name */ 'ZGOOD'", expected: "ZGOOD"},
      {name: "namespaced lowercase value", annotations: "@AbapCatalog.sqlViewName: '/foo/bar'", expected: "/FOO/BAR"},
      {name: "unrelated annotation", annotations: "@Other.sqlViewName: 'ZBAD'", expected: undefined},
      {name: "longer annotation name", annotations: "@AbapCatalog.sqlViewName.extra: 'ZBAD'", expected: undefined},
    ];

    for (const test of cases) {
      it(test.name, async () => {
        const source = `${test.annotations}
define view ZTEST as select from tadir { key pgmid }`;
        const reg = new Registry().addFile(new MemoryFile("ztest.ddls.asddls", source));
        await reg.parseAsync();
        const ddls = reg.getFirstObject()! as DataDefinition;
        expect(ddls.hasParserError()).to.not.equal(true);
        expect(ddls.getSQLViewName()).to.equal(test.expected);
      });
    }

    it("keeps SQL view lookup when the view body cannot be parsed", async () => {
      const source = `// @AbapCatalog.sqlViewName: 'ZBAD'
@AbapCatalog.sqlViewName: 'ZGOOD'
define view ZTEST as select from`;
      const reg = new Registry().addFile(new MemoryFile("ztest.ddls.asddls", source));
      await reg.parseAsync();
      const ddls = reg.getFirstObject()! as DataDefinition;
      expect(ddls.hasParserError()).to.equal(true);
      expect(ddls.getSQLViewName()).to.equal("ZGOOD");
      const lookup = new DDIC(reg).lookupDDLS("ZGOOD");
      expect(lookup?.object).to.equal(ddls);
      expect(lookup?.type).to.be.instanceof(VoidType);
      expect(new DDIC(reg).lookup("ZGOOD").type).to.be.instanceof(VoidType);
      expect(new DDIC(reg).lookupDDLS("ZBAD")).to.equal(undefined);
    });

    for (const source of [
      "// @AbapCatalog.sqlViewName: 'ZBAD'\ndefine view ZTEST as select from",
      "define view ZTEST as select from tadir { @AbapCatalog.sqlViewName: 'ZBAD'",
    ]) {
      it("ignores comments and field annotations in an unparsed body: " + source, async () => {
        const reg = new Registry().addFile(new MemoryFile("ztest.ddls.asddls", source));
        await reg.parseAsync();
        const ddls = reg.getFirstObject()! as DataDefinition;
        expect(ddls.hasParserError()).to.equal(true);
        expect(ddls.getSQLViewName()).to.equal(undefined);
      });
    }

    it("ignores field-level annotations", async () => {
      const source = `define view ZTEST as select from tadir {
  @AbapCatalog.sqlViewName: 'ZBAD'
  key pgmid
}`;
      const reg = new Registry().addFile(new MemoryFile("ztest.ddls.asddls", source));
      await reg.parseAsync();
      const ddls = reg.getFirstObject()! as DataDefinition;
      expect(ddls.hasParserError()).to.not.equal(true);
      expect(ddls.getSQLViewName()).to.equal(undefined);
    });

    it("refreshes the name when the annotation is changed or commented out", async () => {
      const filename = "ztest.ddls.asddls";
      const view = "\ndefine view ZTEST as select from tadir { key pgmid }";
      const reg = new Registry().addFile(new MemoryFile(filename, "@AbapCatalog.sqlViewName: 'ZOLD'" + view));
      await reg.parseAsync();
      const ddls = reg.getFirstObject()! as DataDefinition;
      expect(ddls.getSQLViewName()).to.equal("ZOLD");

      reg.updateFile(new MemoryFile(filename, "@AbapCatalog.sqlViewName: 'ZNEW'" + view));
      await reg.parseAsync();
      expect(ddls.getSQLViewName()).to.equal("ZNEW");

      reg.updateFile(new MemoryFile(filename, "// @AbapCatalog.sqlViewName: 'ZNEW'" + view));
      await reg.parseAsync();
      expect(ddls.hasParserError()).to.not.equal(true);
      expect(ddls.getSQLViewName()).to.equal(undefined);
    });
  });

  it("Get fields", async () => {
    const source = `
@AbapCatalog.sqlViewName: 'ZAG_UNIT_TEST_V'
@AbapCatalog.compiler.compareFilter: true
@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'Hello World'
define view ZAG_UNIT_TEST
  as select from tadir
{
  tadir.pgmid,
  tadir.object,
      @EndUserText.label: 'Local Currency'
      @Consumption.valueHelpDefinition: [{
          qualifier: '',
          entity: {
              name: '/foo/bar',
              element: 'Currency'
          }
      }]
  tadir.obj_name
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zag_unit_test.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);

    const type = ddls.parseType(reg);
    expect(type).to.be.instanceof(StructureType);
    if (type instanceof StructureType) {
      expect(type.getComponents().length).to.equal(3);
      for (const component of type.getComponents()) {
        expect(component.type).to.be.instanceof(VoidType);
      }
    }
  });

  it("Get fields, associations are not fields", async () => {
    const source = `
@AbapCatalog.sqlViewName: '/FOO/BAR'
@AbapCatalog.compiler.compareFilter: true
@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'Hello World'
define view ZAG_UNIT_TEST
  as select from tadir
  association [0..*] to zsdfdsfds as _assoc on _User.BusinessRoleUUID = $projection.BusinessRoleUUID
{
  tadir.pgmid,
  tadir.object,
  tadir.obj_name,
  _assoc
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zag_unit_test.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);

    const type = ddls.parseType(reg);
    expect(type).to.be.instanceof(StructureType);
    if (type instanceof StructureType) {
      expect(type.getComponents().length).to.equal(3);
    }

    expect(ddls.getSQLViewName()).to.equal("/FOO/BAR");
  });

  it("Get get field names", async () => {
    const source = `
define view C_FooBar as select from I_Bar {
    @Search.defaultSearchElement : true
    @ObjectModel.text.element: ['DateFunctionName']
    key DateFunction,
    @Search.defaultSearchElement : true
    _Datefunction._DateFunctionText[1: Language = $session.system_language].DateFunctionName,
    @Search.defaultSearchElement : true
    _Datefunction._DateFunctionText[1: Language = $session.system_language].DateFunctionDescription,
    DateFunctionStartDate,
    DateFunctionEndDate
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zag_unit_test.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);

    const parsed = ddls.getParsedData();
    expect(parsed?.fields.length).to.equal(5);
    expect(parsed?.fields[0].annotations.length).to.equal(2);
    expect(parsed?.fields[0].key).to.equal(true);
    expect(parsed?.fields[1].key).to.equal(false);

    const type = ddls.parseType(reg);
    expect(type).to.be.instanceof(StructureType);
    if (type instanceof StructureType) {
      const components = type.getComponents();
      expect(components.length).to.equal(5);
      expect(components[0].name).to.equal("DateFunction");
      expect(components[1].name).to.equal("DateFunctionName");
    }

    expect(ddls.getDefinitionName()).to.equal("C_FooBar");
  });

  it("get name", async () => {
    const source = `
@Analytics: {dataExtraction.enabled: true}

define view i_name as select from t006b
{
  key Language,
  key UnitOfMeasureCommercialName,
      UnitOfMeasure
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("i_name.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    expect(ddls.getDefinitionName()).to.equal("i_name");
  });

  it("get name, namespaced", async () => {
    const source = `
define view /foo/bar as select from t006b
{
  key Language,
  key UnitOfMeasureCommercialName,
      UnitOfMeasure
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("#foo#bar.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    expect(ddls.getDefinitionName()).to.equal("/foo/bar");
  });

  it("parse, double redirect to same name", async () => {
    const source = `
define view entity I_foo1 as projection on I_foo2
{
  key     Field1,
          _Foo : redirected to I_sdfsd,
          _Bar : redirected to parent I_sdfsd
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("#foo#bar.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    ddls.parseType(reg);
  });

  it("redirected association without blank before redirected", async () => {
    const source = `define view entity I_foo1 as projection on I_foo2
{
  key Field1,
  _Foo:redirected to I_sdfsd
}`;
    const reg = new Registry().addFiles([new MemoryFile("i_foo1.ddls.asddls", source)]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls.getParsedData()?.fields.map(f => [f.name, f.nameInSource])).to.deep.equal([["Field1", "Field1"], ["_Foo", undefined]]);
  });

  it("parse type, union", async () => {
    const source = `
@Metadata.ignorePropagatedAnnotations: true
define view entity ZCDS_union as select from ztopfoo {
    field1 as something
} union select from ztopfoo {
    field1 as something
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zcds_union.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    const parsed = ddls.parseType(reg) as StructureType;
    expect(parsed.getComponents().length).to.equal(1);
  });

  it("projection, fields", async () => {
    const source = `
@EndUserText.label: 'View blah'
@AccessControl.authorizationCheck: #CHECK
define root view entity /foo/b_ar001 as projection on /foo/b_ar001 {
    key blah,
    field1,
    field2
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("#foo#b_ar001.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    const parsed = ddls.parseType(reg) as StructureType;
    expect(parsed.getComponents().length).to.equal(3);
  });

  it("get source", async () => {
    const source = `
define view /FOO/GL_BAR
  as select from /foo/gl_foo
{
  key bukrs      as CompanyCode,
  key valid_from as ValidFrom
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("#foo#gl_bar.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    const sources = ddls.listSources();
    expect(sources?.length).to.equal(1);
    expect(sources![0].name).to.equal("/FOO/GL_FOO");
    expect(sources![0].as).to.equal(undefined);
  });

  it("get source, as'ed", async () => {
    const source = `
define view ZAG_UNIT_TEST as select from ZAG_NO_DTEL as a{
  a.field1,
  a.field2
}`;

    const reg = new Registry().addFiles([
      new MemoryFile("zag_unit_test.ddls.asddls", source),
    ]);

    reg.addFile(new MemoryFile("zag_no_dtel.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZAG_NO_DTEL</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>test</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD09L>
    <TABNAME>ZAG_NO_DTEL</TABNAME>
    <AS4LOCAL>A</AS4LOCAL>
    <TABKAT>0</TABKAT>
    <TABART>APPL1</TABART>
    <BUFALLOW>N</BUFALLOW>
   </DD09L>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>FIELD1</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000004</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000002</LENG>
     <MASK>  CHAR</MASK>
     <DDTEXT>hello</DDTEXT>
    </DD03P>
    <DD03P>
     <FIELDNAME>FIELD2</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000004</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000002</LENG>
     <MASK>  CHAR</MASK>
     <DDTEXT>world</DDTEXT>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`));

    await reg.parseAsync();

    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    const sources = ddls.listSources();
    expect(sources?.length).to.equal(1);
    expect(sources![0].name).to.equal("ZAG_NO_DTEL");
    expect(sources![0].as).to.equal("A");

    const parsed = ddls.parseType(reg) as StructureType | undefined;
    expect(parsed).to.be.instanceof(StructureType);
    const field1 = parsed?.getComponentByName("FIELD1");
    expect(field1).to.not.equal(undefined);
    expect(field1?.getDescription()).to.equal("hello");
    expect(parsed?.getComponentByName("FIELD2")).to.not.equal(undefined);
  });

  it("prefixed, without as", async () => {
    const source = `
define view entity ZI_FIPosition
  as select from I_JournalEntryItem
    inner join   I_Ledger as _Ledger on  _Ledger.IsLeadingLedger = 'X'
                                     and _Ledger.Ledger          = I_JournalEntryItem.Ledger
  {
    key I_JournalEntryItem.SourceLedger,
    key I_JournalEntryItem.CompanyCode
  }`;
    const reg = new Registry().addFiles([
      new MemoryFile("zi_fiposition.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    const parsed = ddls.parseType(reg) as StructureType;
    const components = parsed.getComponents();
    expect(components.length).to.equal(2);
    expect(components[0].type).to.be.instanceof(VoidType);
  });

  it("associations", async () => {
    const source = `
@AbapCatalog.viewEnhancementCategory: [#NONE]
@AccessControl.authorizationCheck: #NOT_REQUIRED
@EndUserText.label: 'Header'
@Metadata.ignorePropagatedAnnotations: true
@ObjectModel.usageType:{
    serviceQuality: #A,
    sizeCategory: #S,
    dataClass: #MIXED
}
define view entity ZI_Header
  as select from I_JournalEntry
  association [0..1] to ZI_BillingDocument as _BillingDocument on  $projection.ReferenceDocumentType     = 'VBRK'
                                                               and $projection.OriginalReferenceDocument = _BillingDocument.BillingDocument
  {
    key CompanyCode,
    key FiscalYear,
    key AccountingDocument,
        OriginalReferenceDocument,
        _BillingDocument.BillingDocument,
        _JournalEntryItem

}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zi_header.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    const parsed = ddls.parseType(reg) as StructureType;
    const components = parsed.getComponents();
    // all components void
    for (const component of components) {
      expect(component.type).to.be.instanceof(VoidType);
    }

    expect(ddls.listKeys().length).to.equal(3);
  });

  it("association with namespace-prefixed target", async () => {
    const source = `
define view entity ZI_NamespacedAssoc
  as select from I_JournalEntry
  association [0..1] to /PF1/C_VH_TRANSTYPE as _transType on $projection.TransactionType = _transType.TransactionType
  association [0..1] to ZI_Regular           as _regular   on $projection.Id = _regular.Id
  {
    key CompanyCode,
        TransactionType,
        Id
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zi_namespacedassoc.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    const parsed = ddls.getParsedData();
    expect(parsed?.associations.length).to.equal(2);
    expect(parsed?.associations[0].name).to.equal("/PF1/C_VH_TRANSTYPE");
    expect(parsed?.associations[0].as).to.equal("_transType");
    expect(parsed?.associations[1].name).to.equal("ZI_Regular");
    expect(parsed?.associations[1].as).to.equal("_regular");
  });

  it("association via voided", async () => {
    const source = `
define view entity ZI_FIPositionBseg
  as select from I_OperationalAcctgDocItem
  {
    key CompanyCode,
    key AccountingDocument,
    key FiscalYear,
    key AccountingDocumentItem,
        ChartOfAccounts,
        AssetClass,

        _ClearingAccountingDocument.DocumentDate as DocumentDateHeader,
        _ClearingAccountingDocument.TaxReportingDate,
        _SalesDoc.SalesDocumentDate

}`;
    const reg = new Registry().addFiles([new MemoryFile("zi_header.ddls.asddls", source)]);

    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    const parsed = ddls.parseType(reg) as StructureType;
    const components = parsed.getComponents();
    // all components void
    for (const component of components) {
      expect(component.type).to.be.instanceof(VoidType);
    }

    expect(ddls.listKeys().length).to.equal(4);
  });

  it("projection with virtual element included in fields", async () => {
    const source = `
define view entity ZTEST_C_ITEM
  as projection on ZTEST_I_ITEM
{
  key     ItemUUID,
          ItemType,
  virtual ItemTypeText : abap.char( 10 ),
          OffsetPre
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("ztest_c_item.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    const parsed = ddls.parseType(reg) as StructureType;
    const names = parsed.getComponents().map(c => c.name.toUpperCase());
    expect(names).to.include("ITEMTYPETEXT");
  });

  it("prefixed, with as, type is determined from the prefixed source", async () => {
    const source = `
define root view entity ZPOC_I_PoItem
  as select from I_PurchaseOrderItem as PoItem

  left outer join zpoc_change as Request
    on  Request.purchasingdocument     = PoItem.PurchaseOrder
    and Request.purchasingdocumentitem = PoItem.PurchaseOrderItem

{
  key PoItem.PurchaseOrder      as PurchasingDocument,
      Request.neworderquantity  as NewOrderQuantity,
      Request.orderquantityunit as OrderQuantityUnit,
      Request.doesnotexist      as DoesNotExist
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zpoc_i_poitem.ddls.asddls", source),
      new MemoryFile("zpoc_change.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZPOC_CHANGE</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>test</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD09L>
    <TABNAME>ZPOC_CHANGE</TABNAME>
    <AS4LOCAL>A</AS4LOCAL>
    <TABKAT>0</TABKAT>
    <TABART>APPL1</TABART>
    <BUFALLOW>N</BUFALLOW>
   </DD09L>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>PURCHASINGDOCUMENT</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
     <DDTEXT>document</DDTEXT>
    </DD03P>
    <DD03P>
     <FIELDNAME>NEWORDERQUANTITY</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>P</INTTYPE>
     <INTLEN>000007</INTLEN>
     <DATATYPE>QUAN</DATATYPE>
     <LENG>000013</LENG>
     <DECIMALS>000003</DECIMALS>
     <MASK>  QUAN</MASK>
     <DDTEXT>quantity</DDTEXT>
    </DD03P>
    <DD03P>
     <FIELDNAME>ORDERQUANTITYUNIT</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000006</INTLEN>
     <DATATYPE>UNIT</DATATYPE>
     <LENG>000003</LENG>
     <MASK>  UNIT</MASK>
     <DDTEXT>unit</DDTEXT>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`),
    ]);
    await reg.parseAsync();
    const ddls = reg.getObject("DDLS", "ZPOC_I_POITEM") as DataDefinition;
    expect(ddls).to.not.equal(undefined);
    const parsed = ddls.parseType(reg) as StructureType;

    // voided source, but the prefix is known
    const void1 = parsed.getComponentByName("PurchasingDocument");
    expect(void1).to.be.instanceof(VoidType);
    expect((void1 as VoidType).getVoided()).to.equal("I_PURCHASEORDERITEM");

    const quantity = parsed.getComponentByName("NewOrderQuantity");
    expect(quantity).to.be.instanceof(PackedType);
    expect((quantity as PackedType).getLength()).to.equal(7);
    expect((quantity as PackedType).getDecimals()).to.equal(3);

    expect(parsed.getComponentByName("OrderQuantityUnit")).to.be.instanceof(CharacterType);

    expect(parsed.getComponentByName("DoesNotExist")).to.be.instanceof(UnknownType);

    expect(ddls.listKeys()).to.deep.equal(["PurchasingDocument"]);
  });

  it("prefixed, with as, voided sources", async () => {
    const source = `
@AccessControl.authorizationCheck: #NOT_REQUIRED
@EndUserText.label: 'PO Item with Change Request'
@Metadata.ignorePropagatedAnnotations: true
@ObjectModel.usageType: { serviceQuality: #X, sizeCategory: #M, dataClass: #MIXED }
define root view entity ZPOC_I_PoItem
  as select from I_PurchaseOrderItem as PoItem

  inner join      I_PurchaseOrder as PoHeader
    on PoHeader.PurchaseOrder = PoItem.PurchaseOrder

  left outer join I_ProductText   as MaterialText
    on  MaterialText.Product  = PoItem.Material
    and MaterialText.Language = $session.system_language

{
  key PoItem.PurchaseOrder        as PurchasingDocument,
  key PoItem.PurchaseOrderItem    as PurchasingDocumentItem,

      PoHeader.PurchaseOrderType  as PurchasingDocumentType,

      @Semantics.quantity.unitOfMeasure: 'OrderQuantityUnit'
      PoItem.OrderQuantity        as OrderQuantity,
      // the annotation above ties the quantity to its unit
      MaterialText.ProductName    as MaterialName
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zpoc_i_poitem.ddls.asddls", source),
    ]);
    await reg.parseAsync();
    const ddls = reg.getFirstObject()! as DataDefinition;
    expect(ddls.hasParserError()).to.equal(undefined);
    const parsed = ddls.parseType(reg) as StructureType;
    expect(parsed.getComponents().length).to.equal(5);

    // all voided via the source, none of them "DDLS:fieldname"
    for (const component of parsed.getComponents()) {
      expect(component.type).to.be.instanceof(VoidType);
      expect((component.type as VoidType).getVoided()).to.not.contain("DDLS:fieldname");
    }
    expect((parsed.getComponentByName("MaterialName") as VoidType).getVoided()).to.equal("I_PRODUCTTEXT");

    expect(ddls.listKeys()).to.deep.equal(["PurchasingDocument", "PurchasingDocumentItem"]);
  });

  const personDtel = new MemoryFile("zperson_id.dtel.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZPERSON_ID</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>person id</DDTEXT>
    <DTELMASTER>E</DTELMASTER>
    <DATATYPE>INT4</DATATYPE>
    <LENG>000010</LENG>
    <OUTPUTLEN>000011</OUTPUTLEN>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`);

  const personTabl = new MemoryFile("ztest_person.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTEST_PERSON</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>person</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>ID</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ROLLNAME>ZPERSON_ID</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <NOTNULL>X</NOTNULL>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
    <DD03P>
     <FIELDNAME>NAME</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000080</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000040</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`);

  const addressTabl = new MemoryFile("ztest_address.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTEST_ADDRESS</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>address</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>PERSON_ID</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ROLLNAME>ZPERSON_ID</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <NOTNULL>X</NOTNULL>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
    <DD03P>
     <FIELDNAME>CITY</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000060</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000030</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`);

  it("unprefixed, with as, type is determined from the source", async () => {
    const source = `
define view entity zi_test_person as select from ztest_person
{
    key id as PersonId,
    name as Name
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zi_test_person.ddls.asddls", source),
      personDtel,
      personTabl,
    ]);
    await reg.parseAsync();
    const ddls = reg.getObject("DDLS", "ZI_TEST_PERSON") as DataDefinition;
    const parsed = ddls.parseType(reg) as StructureType;
    expect(parsed.getComponents().length).to.equal(2);

    const id = parsed.getComponentByName("PersonId");
    expect(id).to.be.instanceof(IntegerType);
    expect(id?.getQualifiedName()).to.equal("ZPERSON_ID");

    const name = parsed.getComponentByName("Name");
    expect(name).to.be.instanceof(CharacterType);
    expect((name as CharacterType).getLength()).to.equal(40);

    expect(ddls.listKeys()).to.deep.equal(["PersonId"]);
  });

  it("unprefixed, without as, type is determined from the source", async () => {
    const source = `
define view entity zi_test_person as select from ztest_person
{
    key id,
    name
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zi_test_person.ddls.asddls", source),
      personDtel,
      personTabl,
    ]);
    await reg.parseAsync();
    const ddls = reg.getObject("DDLS", "ZI_TEST_PERSON") as DataDefinition;
    const parsed = ddls.parseType(reg) as StructureType;
    expect(parsed.getComponents().length).to.equal(2);
    expect(parsed.getComponentByName("id")).to.be.instanceof(IntegerType);
    expect(parsed.getComponentByName("name")).to.be.instanceof(CharacterType);
  });

  it("unprefixed, join, type is determined from the source containing the field", async () => {
    const source = `
define view entity zi_test_person as select from ztest_person
  inner join ztest_address on ztest_address.person_id = ztest_person.id
{
    key id   as PersonId,
        name as Name,
        city as City
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zi_test_person.ddls.asddls", source),
      personDtel,
      personTabl,
      addressTabl,
    ]);
    await reg.parseAsync();
    const ddls = reg.getObject("DDLS", "ZI_TEST_PERSON") as DataDefinition;
    expect(ddls.listSources()?.length).to.equal(2);
    const parsed = ddls.parseType(reg) as StructureType;

    expect(parsed.getComponentByName("PersonId")).to.be.instanceof(IntegerType);

    const name = parsed.getComponentByName("Name");
    expect(name).to.be.instanceof(CharacterType);
    expect((name as CharacterType).getLength()).to.equal(40);

    const city = parsed.getComponentByName("City");
    expect(city).to.be.instanceof(CharacterType);
    expect((city as CharacterType).getLength()).to.equal(30);
  });

  it("unprefixed, field not found in any source, falls back to void", async () => {
    const source = `
define view entity zi_test_person as select from ztest_person
{
    key id as PersonId,
    doesnotexist as DoesNotExist
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zi_test_person.ddls.asddls", source),
      personDtel,
      personTabl,
    ]);
    await reg.parseAsync();
    const ddls = reg.getObject("DDLS", "ZI_TEST_PERSON") as DataDefinition;
    const parsed = ddls.parseType(reg) as StructureType;

    expect(parsed.getComponentByName("PersonId")).to.be.instanceof(IntegerType);
    const notFound = parsed.getComponentByName("DoesNotExist");
    expect(notFound).to.be.instanceof(VoidType);
    expect((notFound as VoidType).getVoided()).to.equal("DDLS:fieldname:ZI_TEST_PERSON");
  });

  it("unprefixed, expressions are not looked up in the sources", async () => {
    const source = `
define view entity zi_test_person as select from ztest_person
{
    key id as PersonId,
    'X' as Flag,
    cast( name as abap.char( 10 ) ) as name
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zi_test_person.ddls.asddls", source),
      personDtel,
      personTabl,
    ]);
    await reg.parseAsync();
    const ddls = reg.getObject("DDLS", "ZI_TEST_PERSON") as DataDefinition;
    expect(ddls.hasParserError()).to.equal(undefined);

    const fields = ddls.getParsedData()!.fields;
    expect(fields.map(f => f.name)).to.deep.equal(["PersonId", "Flag", "name"]);
    expect(fields[0].nameInSource).to.equal("id");
    expect(fields[1].nameInSource).to.equal(undefined);
    expect(fields[2].nameInSource).to.equal(undefined);

    const parsed = ddls.parseType(reg) as StructureType;
    expect(parsed.getComponentByName("PersonId")).to.be.instanceof(IntegerType);
    for (const name of ["Flag", "name"]) {
      const type = parsed.getComponentByName(name);
      expect(type).to.be.instanceof(VoidType);
      expect((type as VoidType).getVoided()).to.equal("DDLS:fieldname:ZI_TEST_PERSON");
    }
  });

  describe("description", () => {
    function ddlsXml(ddtext: string | undefined): string {
      return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DDLS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DDLS>
    <DDLNAME>ZI_TEST</DDLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>${ddtext === undefined ? "" : `\n    <DDTEXT>${ddtext}</DDTEXT>`}
    <SOURCE_TYPE>W</SOURCE_TYPE>
   </DDLS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    }

    async function getDescription(source: string, ddtext: string | undefined, parserError = false): Promise<string | undefined> {
      const reg = new Registry().addFiles([
        new MemoryFile("zi_test.ddls.xml", ddlsXml(ddtext)),
        new MemoryFile("zi_test.ddls.asddls", source),
      ]);
      await reg.parseAsync();
      const ddls = reg.getFirstObject()! as DataDefinition;
      expect(ddls.hasParserError() === true).to.equal(parserError);
      return ddls.getDescription();
    }

    it("no label in hierarchy source, DDTEXT in XML", async () => {
      const source = `define hierarchy ZI_TEST
  as parent child hierarchy (
    source ZI_ORGUNIT
    child to parent association _Parent
    siblings order by OrgUnitName ascending
  )
{
  key NodeID,
  ParentNodeID
}`;
      expect(await getDescription(source, "XCO test hierarchy")).to.equal("XCO test hierarchy");
    });

    it("no label in view entity source, DDTEXT in XML", async () => {
      const source = `define view entity ZI_TEST as select from tadir { key pgmid }`;
      expect(await getDescription(source, "From XML")).to.equal("From XML");
    });

    it("label wins over DDTEXT", async () => {
      const source = `@EndUserText.label: 'From source'
define view entity ZI_TEST as select from tadir { key pgmid }`;
      expect(await getDescription(source, "From XML")).to.equal("From source");
    });

    it("label with escaped apostrophe, slash and umlaut", async () => {
      const source = `@AccessControl.authorizationCheck: #NOT_REQUIRED
@EndUserText.label: 'Kunde\\'s Bestellung / Übersicht'
define view entity ZI_TEST as select from tadir { key pgmid }`;
      expect(await getDescription(source, "From XML")).to.equal("Kunde's Bestellung / Übersicht");
    });

    it("field label is not the entity description", async () => {
      const source = `@AccessControl.authorizationCheck: #NOT_REQUIRED
define view entity ZI_TEST as select from tadir {
  key pgmid,
  @EndUserText.label: 'Amount'
  object
}`;
      expect(await getDescription(source, "From XML")).to.equal("From XML");
    });

    it("field label only and no DDTEXT", async () => {
      const source = `define view entity ZI_TEST as select from tadir {
  @EndUserText.label: 'Amount'
  key pgmid
}`;
      expect(await getDescription(source, undefined)).to.equal(undefined);
    });

    it("no label and no DDTEXT", async () => {
      const source = `define view entity ZI_TEST as select from tadir { key pgmid }`;
      expect(await getDescription(source, undefined)).to.equal(undefined);
    });

    it("parser error, label in source", async () => {
      const source = `@EndUserText.label: 'From source'
define view entity ZI_TEST as select from tadir { key pgmid, this is not CDS }`;
      expect(await getDescription(source, "From XML", true)).to.equal("From source");
    });

    it("parser error, no label, DDTEXT in XML", async () => {
      const source = `define view entity ZI_TEST as select from tadir { key pgmid, this is not CDS }`;
      expect(await getDescription(source, "From XML", true)).to.equal("From XML");
    });
  });
  describe("sources", () => {
    async function parse(source: string, extra: MemoryFile[] = []) {
      const reg = new Registry().addFiles([new MemoryFile("zi_params.ddls.asddls", source), ...extra]);
      await reg.parseAsync();
      const ddls = reg.getObject("DDLS", "ZI_PARAMS") as DataDefinition;
      return {ddls, reg};
    }

    it("source name of a path expression is written out, its target is not resolved", async () => {
      const {ddls} = await parse(`define view entity zi_params as select from zi_head._assoc as o { key o.matnr }`);
      expect(ddls.listSources()).to.deep.equal([{name: "ZI_HEAD._ASSOC", as: "O"}]);
    });

    it("source name of a function call", async () => {
      const {ddls} = await parse(`define view entity zi_params with parameters p_from : abap.dats
  as select from series_generate_date( date_start => :p_from, increment => interval 1 day ) as s { key s.element as date_val }`);
      expect(ddls.listSources()).to.deep.equal([{name: "SERIES_GENERATE_DATE", as: "S"}]);
    });

    for (const source of ["zi_other( p_key : $parameters.p_key )", "zother( p_key : $parameters.p_key )"]) {
      it("source name without its parameters: " + source, async () => {
        const name = source.substring(0, source.indexOf("(")).trim();
        const other = new MemoryFile(name + ".ddls.asddls", `define view entity ${name}
  with parameters p_key : abap.char(4)
  as select from ztest_person { key name as key_field }`);
        const {ddls, reg} = await parse(`define view entity zi_params
  with parameters p_key : abap.char(4)
  as select from ${source} as o { key o.key_field }`, [other, personTabl, personDtel]);
        expect(ddls.listSources()).to.deep.equal([{name: name.toUpperCase(), as: "O"}]);
        const type = ddls.parseType(reg) as StructureType;
        expect(type.getComponentByName("key_field")).to.be.instanceOf(CharacterType);
        expect((type.getComponentByName("key_field") as CharacterType).getLength()).to.equal(40);
      });
    }

    it("alias without AS in a DDIC-based view", async () => {
      const {ddls, reg} = await parse(`@AbapCatalog.sqlViewName: 'ZVPARAMS'
define view zi_params as select from ztest_person person { key person.name }`, [personTabl, personDtel]);
      expect(ddls.listSources()).to.deep.equal([{name: "ZTEST_PERSON", as: "PERSON"}]);
      const type = ddls.parseType(reg) as StructureType;
      expect((type.getComponentByName("name") as CharacterType).getLength()).to.equal(40);
    });

    it("an aliased source is not named by its entity name", async () => {
      const {ddls, reg} = await parse(`define view entity zi_params as select from ztest_person as person {
  key person.name,
  ztest_person.id
}`, [personTabl, personDtel]);
      const type = ddls.parseType(reg) as StructureType;
      expect(type.getComponentByName("name")).to.be.instanceOf(CharacterType);
      expect(type.getComponentByName("id")).to.be.instanceOf(UnknownType);
    });

    it("sources of a parenthesized join", async () => {
      const {ddls, reg} = await parse(`define view entity zi_params as select from
  ( ztest_person as a inner join ztest_person as b on a.id = b.id ) {
  key a.name,
  b.id
}`, [personTabl, personDtel]);
      expect(ddls.listSources()).to.deep.equal([{name: "ZTEST_PERSON", as: "A"}, {name: "ZTEST_PERSON", as: "B"}]);
      const type = ddls.parseType(reg) as StructureType;
      expect((type.getComponentByName("name") as CharacterType).getLength()).to.equal(40);
      expect(type.getComponentByName("id")).to.be.instanceOf(IntegerType);
    });

    it("association name without the parameters of its target", async () => {
      const {ddls} = await parse(`define view entity zi_params as select from ztest_person
  association [0..1] to zi_other( p_key : 'A' ) on zi_other.key_field = ztest_person.name
  association [0..1] to zi_other( p_key : 'B' ) as _other on _other.key_field = ztest_person.name
{
  key name,
  zi_other,
  _other
}`, [personTabl, personDtel]);
      const parsed = ddls.getParsedData()!;
      expect(parsed.associations).to.deep.equal([{name: "zi_other", as: undefined}, {name: "zi_other", as: "_other"}]);
      expect(parsed.relations).to.deep.equal(parsed.associations);
      expect(parsed.fields.map(f => f.name)).to.deep.equal(["name"]);
    });

    it("an aliased association is not named by its target", async () => {
      const {ddls, reg} = await parse(`define view entity zi_params as select from ztest_person
  association [0..1] to zi_other as _other on _other.key_field = ztest_person.name
{
  key name,
  _other.key_field as via_alias,
  zi_other.key_field as via_target,
  _other,
  zi_other
}`, [personTabl, personDtel]);
      expect(ddls.getParsedData()!.fields.map(f => f.name)).to.deep.equal(["name", "via_alias", "via_target", "zi_other"]);
      const type = ddls.parseType(reg) as StructureType;
      expect(type.getComponentByName("via_alias")).to.be.instanceOf(VoidType);
      expect(type.getComponentByName("via_target")).to.be.instanceOf(UnknownType);
    });

    it("association alias with a namespace", async () => {
      const {ddls} = await parse(`define view entity zi_params as select from ztest_person
  association [0..1] to /abc/i_other as /abc/_other on /abc/_other.key_field = ztest_person.name
{
  key name,
  /abc/_other
}`, [personTabl, personDtel]);
      const parsed = ddls.getParsedData()!;
      expect(parsed.associations).to.deep.equal([{name: "/abc/i_other", as: "/abc/_other"}]);
      expect(parsed.fields.map(f => f.name)).to.deep.equal(["name"]);
    });
  });

  describe("parameters", () => {
    async function parse(source: string, extra: MemoryFile[] = []) {
      const reg = new Registry().addFiles([new MemoryFile("zi_params.ddls.asddls", source), ...extra]);
      await reg.parseAsync();
      const ddls = reg.getObject("DDLS", "ZI_PARAMS") as DataDefinition;
      return {ddls, reg};
    }

    it("lists the parameters with type and annotations", async () => {
      // "@<" is not allowed in view entities, only in DDIC-based views, table functions and hierarchies
      const {ddls} = await parse(`@AbapCatalog.sqlViewName: 'ZVPARAMS'
define view zi_params
  with parameters
    @Environment.systemField: #SYSTEM_LANGUAGE
    p_language : spras,
    p_text     : abap.char( 10 ) @<EndUserText.label: 'Text',
    p_amount   : abap.dec(10,2)
  as select from t000 { key mandt }`);
      expect(ddls.getParsedData()?.parameters).to.deep.equal([
        {name: "p_language", type: "spras", annotations: ["@Environment.systemField: #SYSTEM_LANGUAGE"]},
        {name: "p_text", type: "abap.char(10)", annotations: ["@<EndUserText.label: 'Text'"]},
        {name: "p_amount", type: "abap.dec(10,2)", annotations: []},
      ]);
    });

    it("external name is not the parameter name", async () => {
      const {ddls} = await parse(`define external entity zi_params external name EXT_PARAMS
  with parameters p_key : abap.char(4) external name EXT_KEY
{
  key field1 : abap.char(4) external name FIELD1;
}`);
      expect(ddls.getParsedData()?.parameters.map(p => p.name)).to.deep.equal(["p_key"]);
    });

    it("parameters added by an extension are not its own", async () => {
      const {ddls} = await parse(`extend abstract entity zi_params with parameters p_extra : abap.char(1) with {
  extra_field : abap.char(1);
}`);
      expect(ddls.getParsedData()?.parameters).to.deep.equal([]);
    });

    it("no parameters", async () => {
      const {ddls} = await parse(`define view entity zi_params as select from t000 { key mandt }`);
      expect(ddls.getParsedData()?.parameters).to.deep.equal([]);
    });

    it("elements selecting a parameter have its type", async () => {
      const {ddls, reg} = await parse(`@AbapCatalog.sqlViewName: 'ZVPARAMS'
define view zi_params
  with parameters p_text : abap.char(10), p_amount : abap.dec(10,2), p_language : spras
  as select from t000 {
  key mandt,
  $parameters.p_text as text,
  :p_amount as amount,
  $Parameters.P_LANGUAGE as language,
  $parameters.p_missing as missing
}`);
      const type = ddls.parseType(reg) as StructureType;
      expect(type.getComponentByName("text")).to.be.instanceOf(CharacterType);
      expect((type.getComponentByName("text") as CharacterType).getLength()).to.equal(10);
      expect(type.getComponentByName("amount")).to.be.instanceOf(PackedType);
      expect((type.getComponentByName("amount") as PackedType).getDecimals()).to.equal(2);
      expect(type.getComponentByName("language")).to.be.instanceOf(VoidType);
      // reported by cds_check_syntax, not again by unknown_types where the entity is used
      expect((type.getComponentByName("missing") as VoidType).getVoided()).to.equal("DDLS:parameter:ZI_PARAMS");
    });

    it("parameter typed with a CDS simple type", async () => {
      const {ddls, reg} = await parse(`define view entity zi_params
  with parameters p_simple : zsimple
  as select from t000 { key mandt, $parameters.p_simple as simple }`,
                                      [new MemoryFile("zsimple.drty.acds", "define type zsimple : abap.char(3)")]);
      const type = ddls.parseType(reg) as StructureType;
      expect(type.getComponentByName("simple")).to.be.instanceOf(CharacterType);
      expect((type.getComponentByName("simple") as CharacterType).getLength()).to.equal(3);
    });

    it("parameter types: CDS names of built-in types, data elements", async () => {
      const {ddls, reg} = await parse(`define view entity zi_params
  with parameters p_d16 : abap.d16n, p_d34 : abap.d34n, p_flt : abap.fltp, p_utc : abap.utcl, p_id : zperson_id, p_tab : ztest_person,
    p_bad : abap.nonsense, p_upper : ABAP.CHAR(2)
  as select from ztest_person {
  key id,
  $parameters.p_d16 as d16,
  $parameters.p_d34 as d34,
  $parameters.p_flt as flt,
  $parameters.p_utc as utc,
  $parameters.p_id as id_value,
  $parameters.p_tab as tab,
  $parameters.p_bad as bad,
  $parameters.p_upper as upper
}`, [personDtel, personTabl]);
      const type = ddls.parseType(reg) as StructureType;
      // the length is optional in CDS, decimal floating point numbers are FloatingPointType as for the ABAP Dictionary
      for (const [name, length] of [["d16", 16], ["d34", 34], ["flt", 16]] as const) {
        expect(type.getComponentByName(name)).to.be.instanceOf(FloatingPointType);
        expect((type.getComponentByName(name) as FloatingPointType).getLength()).to.equal(length);
      }
      expect(type.getComponentByName("utc")).to.be.instanceOf(UTCLongType);
      expect(type.getComponentByName("id_value")).to.be.instanceOf(IntegerType);
      expect(type.getComponentByName("id_value")?.getQualifiedName()).to.equal("ZPERSON_ID");
      // a parameter is elementary, a table is not a data element
      expect((type.getComponentByName("tab") as UnknownType).getError()).to.equal("ztest_person not found, lookupDataElement");
      expect(type.getComponentByName("bad")).to.be.instanceOf(UnknownType);
      // keywords can be upper case, names are not case sensitive
      expect((type.getComponentByName("upper") as CharacterType).getLength()).to.equal(2);
    });
  });

  it("path via an association of the entity itself, name without underscore", async () => {
    const reg = new Registry().addFiles([new MemoryFile("zi_test_person.ddls.asddls", `define view entity zi_test_person
  as select from ztest_person
  association [0..1] to ztest_person as manager on manager.id = $projection.PersonId
{
  key id as PersonId,
  manager.name as ManagerName
}`), personDtel, personTabl]);
    await reg.parseAsync();
    const type = (reg.getObject("DDLS", "ZI_TEST_PERSON") as DataDefinition).parseType(reg) as StructureType;
    expect((type.getComponentByName("ManagerName") as VoidType).getVoided()).to.equal("DDLS:association");
  });

  it("path via an association exposed by the source, name without underscore", async () => {
    const reg = new Registry().addFiles([new MemoryFile("zi_test_base.ddls.asddls", `define view entity zi_test_base
  as select from ztest_person
  association [0..1] to ztest_person as manager on manager.id = $projection.PersonId
{
  key id as PersonId,
  manager
}`), new MemoryFile("zi_test_top.ddls.asddls", `define view entity zi_test_top
  as select from zi_test_base
{
  key PersonId,
  manager.name as ManagerName
}`), personDtel, personTabl]);
    await reg.parseAsync();
    const base = reg.getObject("DDLS", "ZI_TEST_BASE") as DataDefinition;
    expect(base.exposesAssociation("MANAGER")).to.equal(true);
    expect(base.exposesAssociation("PersonId")).to.equal(false);
    const type = (reg.getObject("DDLS", "ZI_TEST_TOP") as DataDefinition).parseType(reg) as StructureType;
    expect((type.getComponentByName("ManagerName") as VoidType).getVoided()).to.equal("DDLS:association");
  });

  it("a declared association which is not exposed is not listed", async () => {
    const reg = new Registry().addFiles([new MemoryFile("zi_test_base.ddls.asddls", `define view entity zi_test_base
  as select from ztest_person
  association [0..1] to ztest_person as manager on manager.id = $projection.PersonId
{
  key id as PersonId
}`), personDtel, personTabl]);
    await reg.parseAsync();
    expect((reg.getObject("DDLS", "ZI_TEST_BASE") as DataDefinition).exposesAssociation("manager")).to.equal(false);
  });

  describe("session variables", () => {
    it("elements selecting a session variable have its type", async () => {
      const reg = new Registry().addFile(new MemoryFile("zi_session.ddls.asddls", `define view entity zi_session
  as select from t000 {
  key mandt,
  $session.client as client,
  $session.system_date as system_date,
  $session.system_language as language,
  $Session.User as user_name,
  $SESSION.USER_DATE as user_date,
  $session.user_timezone as timezone,
  $session.bs_instance_id as instance,
  $session.bs_zone_id as zone,
  $session.system_time as time
}`));
      await reg.parseAsync();
      const type = (reg.getObject("DDLS", "ZI_SESSION") as DataDefinition).parseType(reg) as StructureType;
      const length = (name: string) => (type.getComponentByName(name) as CharacterType).getLength();
      expect(type.getComponentByName("client")).to.be.instanceOf(CharacterType);
      expect(length("client")).to.equal(3);
      expect(type.getComponentByName("system_date")).to.be.instanceOf(DateType);
      expect(length("language")).to.equal(1);
      expect(length("user_name")).to.equal(12);
      expect(type.getComponentByName("user_date")).to.be.instanceOf(DateType);
      expect(length("timezone")).to.equal(6);
      expect(type.getComponentByName("instance")).to.be.instanceOf(StringType);
      expect(type.getComponentByName("zone")).to.be.instanceOf(StringType);
      // #SYSTEM_TIME is a system field of parameters, there is no session variable
      expect((type.getComponentByName("time") as UnknownType).getError())
        .to.equal("CDS session variable system_time not found, ZI_SESSION");
    });
  });
});