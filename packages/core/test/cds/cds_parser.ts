import {expect} from "chai";
import {CDSLexer} from "../../src/cds/cds_lexer";
import {CDSParser} from "../../src/cds/cds_parser";
import {ExpressionNode} from "../../src/abap/nodes";
import {MemoryFile} from "../../src/files/memory_file";
import {CDSDefineType, CDSFunction, CDSParametersSelect, CDSPrefixedName, CDSSource} from "../../src/cds/expressions";

describe("CDS Parser", () => {

  it("basic", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from zhvam_cust {
  key foo as sdfdsf
}`;
    const file = new MemoryFile("zhvamfoocust.ddls.asddls", cds);
    const result = CDSLexer.run(file);
    expect(result.length).to.equal(18);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("ending with colon", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from zhvam_cust {
  key foo as sdfdsf
};`;
    const file = new MemoryFile("zhvamfoocust.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("two fields", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
    define view zhvamfoocust as select from zhvam_cust {
        key foo as sdfdsf,
        client
    };`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("more annotations", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZAG_UNIT_TEST_V'
@AbapCatalog.compiler.compareFilter: true
@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'Hello'
define view ZAG_UNIT_TEST
  as select from tadir
{
  pgmid,
  object,
  obj_name
} `;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("more annotations, label with double quote", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZAG_UNIT_TEST_V'
@AbapCatalog.compiler.compareFilter: true
@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'Hel''lo'
define view ZAG_UNIT_TEST
  as select from tadir
{
  pgmid,
  object,
  obj_name
} `;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("element annotation", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
    define view zhvamfoocust as select from zhvam_cust {
        key foo as sdfdsf,
        @Semantics.language
        client
    };`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("numbers", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
    define view zhvamf3oocust as select from zhv3am_cust {
        key fo3o as sdf3dsf,
        cli3ent
    };`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("single quoted text containing spaces", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
@EndUserText.label: 'foo bar hello world'
define view zhvamfoocust as select from zhvam_cust {
  key foo as sdfdsf,
  sdfds
};`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("underscore in annotation value", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
@AccessControl.authorizationCheck: #NOT_ALLOWED
define view zhvamfoocust as select from zhvam_cust {
  key foo as sdfdsf,
  sdfds
};`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("single line comment", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from zhvam_cust {
  // sdfdsfjsl jfsdlkfds lkjfds fdslkfds lkjfds lkfs
  key foo as sdfdsf
};`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("association", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from zhvam_cust
association [1..1] to I_CalendarQuarter as _CalendarQuarter on $projection.CalendarQuarter = _CalendarQuarter.CalendarQuarter
{
  // sdfdsfjsl jfsdlkfds lkjfds fdslkfds lkjfds lkfs
  key foo as sdfdsf
};`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("numeric annotation value", () => {
    const cds = `@AbapCatalog.buffering.numberOfKeyFields: 2
define view zhvamfoocust as select from zhvam_cust
{
  key foo as sdfdsf
};`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("decimal annotation value", () => {
    const cds = `define view zhvamfoocust as select from zhvam_cust
{
  @Search.fuzzinessThreshold: 0.8
  key foo as sdfdsf
};`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("nested annotation value", () => {
    const cds = `@Analytics: {dataExtraction.enabled: true}
define view zhvamfoocust as select from zhvam_cust
{
  key foo as sdfdsf
};`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("cast", () => {
    const cds = `define view zhvamfoocust as select from zhvam_cust
{
  key cast(foo as bar) as sdfdsf
};`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("where", () => {
    const cds = `define view zhvamfoocust as select from zhvam_cust
{
  key foo as sdfdsf
} WHERE foo.bar = 'A'`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("qualified name", () => {
    const cds = `define view zhvamfoocust as select from zhvam_cust
{
  key zhvam_cust.foo as sdfdsf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("another annotation case", () => {
    const cds = `@Analytics : {dataCategory: #DIMENSION, dataExtraction.enabled : true}
define view zhvamfoocust as select from zhvam_cust
{
  key zhvam_cust.foo as sdfdsf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("double nested annotation case", () => {
    const cds = `@Analytics:{ dataExtraction: { enabled: true } }
define view zhvamfoocust as select from zhvam_cust
{
  key zhvam_cust.foo as sdfdsf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("more cast", () => {
    const cds = `
define view zhvamfoocust as select from zhvam_cust
{
  key zhvam_cust.foo as sdfdsf,
  cast ( substring( cast( foo.from_timestamp as abap.char( 17 ) ), 1, 8 ) as abap.dats ) as ValidityStartDate
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("dash in text", () => {
    const cds = `@EndUserText.label: 'Status - Text'
define view zhvamfoocust as select from zhvam_cust
{
  key zhvam_cust.foo as sdfdsf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("abstract entity", () => {
    const cds = `
    define abstract entity sdfdsfds
    {
      key TransportRequestID : trkorr;
    }`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("define root abstract entity with association", () => {
    const cds = `
    define root abstract entity I_PARAM_SHARE_DRAFT
    {
      key DummyKey : abap.char(1);
      Users  : association [1..*] to I_PARAM_SHARE_DRAFT_Content on 1 = 1;
    }`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("multi line comment", () => {
    const cds = `
    /*+[hideWarning] { "IDS" : [ "CARDINALITY_CHECK" ]  }       UserID is not key of sdfds*/
    define abstract entity sdfdsfds
    {
      key TransportRequestID : trkorr;
    }`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("CASE function", () => {
    const cds = `
@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from I_asdfsd {
     case substring('sdf', 1, 2)
       when 'YY' then 'X'
       else  ''
       end as sdf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("minus one", () => {
    const cds = `
@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from I_asdfsd {
     case substring('sdf', -1, 2)
       when 'YY' then 'X'
       else  ''
       end as sdf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("CASE function, parened", () => {
    const cds = `
@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from I_asdfsd {
     (case substring('sdf', 1, 2)
       when 'YY' then 'X'
       else  ''
       end ) as sdf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("CASE function, num values", () => {
    const cds = `
@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from I_asdfsd {
     case substring('sdf', 1, 2)
       when 'YY' then 1
       else  2
       end as sdf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("compare operators, without preceding or trailing spaces", () => {
    const cds = `
@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from I_asdfsd {
  case
    when I_asdfsd.Name='' then 2
    when I_asdfsd.Name<'' then 2
    when I_asdfsd.Name>'' then 2
    else 1
  end as sdf
}
`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("compare operator ne", () => {
    const cds = `
@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from I_asdfsd {
  case
    when I_asdfsd.Name <> '' then 2
    else 1
  end as sdf
}
`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("compare operator ge", () => {
    const cds = `
@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from I_asdfsd {
  case
    when I_asdfsd.Name >= '' then 2
    else 1
  end as sdf
}
`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("compare operator le", () => {
    const cds = `
@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from I_asdfsd {
  case
    when I_asdfsd.Name <= '' then 2
    else 1
  end as sdf
}
`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("provider contract projection", () => {
    const cds = `
define root view entity name1
  provider contract transactional_interface
  as projection on name3
{
  key field1,
      field2
}
`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("abstract without key", () => {
    const cds = `
define abstract entity name1
{
  name2 : type2;
  name3 : type3;
}
`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("abstract with abap type", () => {
    const cds = `
define abstract entity footbar2
{
  key context : abap.string;
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("select AS", () => {
    const cds = `
define view zsdfsd as select from Blah as foo {
  foo.Name
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("select max", () => {
    const cds = `
define view zsdfsd as select from Blah as foo {
  max(foo.Name) as sdfsdf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("extension, ANNOTATE ENTITY", () => {
    const cds = `
@Metadata.layer: #CORE
annotate entity ZFOO with {
  @EndUserText.label: 'Hello'
  FooBar;
}`;
    const file = new MemoryFile("foobar.ddls.asddlsx", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("extension, ANNOTATE VIEW", () => {
    const cds = `
annotate view ZACB_C_Label_S with
{
  @UI.facet: [ {
    id: 'Transport',
    purpose: #STANDARD,
    type: #IDENTIFICATION_REFERENCE,
    label: 'Transport',
    position: 1 ,
    hidden: #(HideTransport)
  } ]
  SingletonID;

  TransportRequestID;
}`;
    const file = new MemoryFile("zacb_c_label_s.ddlx.asddlxs", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("extension, parsing error", () => {
    const cds = `
@Metadata.layer: #CORE
sdfsdfsdfsdf entity ZFOO with {
  @EndUserText.label: 'Hello'
  FooBar;
}`;
    const file = new MemoryFile("foobar.ddls.asddlsx", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.equal(undefined);
  });

  it("projection", () => {
    const cds = `
@EndUserText.label: 'View blah'
@AccessControl.authorizationCheck: #CHECK
define root view entity /foo/b_ar001 as projection on /foo/b_ar001 {
    key blah,
    field1,
    field2
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("namespace 1", () => {
    const cds = `
define root view entity /foo/basr as select from zsdfsdf {
  key variant as var,
      comment as comment
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("namespace 2", () => {
    const cds = `
define root view entity /foo/basr as select from /foo/sdf {
  key variant as var,
      comment as comment
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("root custom", () => {
    const cds = `
define root custom entity /foo/bar
{
  key ReportGuid : abap.char( 22 );
  S_Tab    : tabname;
  @Consumption.filter:{ hidden:true }
  A_Del      : abap.char( 1 );
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("namespaced composition", () => {
    const cds = `
define root view /bar/fsdfsd as select from /foo/sdf as header composition [0..*] of /foo/bar as _item
{
  key guid,
  key cprog,
      message,

      /*Association*/
      _item
}
`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("from, parametered", () => {
    const cds = `
define view entity namename
  as select from entityname
                 ( parm1:1, parm2:2, parm3:'foo' )
                                           as source1
    inner join   blah                     as _source2
      on foo.sdfsdf = _source2.sdfsdf3
  {
    key source1.foo1,
    key source1.foo2,
        source1.foo3,
        _source2.foo4
  }
`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("annotation without value", () => {
    const cds = `
define root custom entity /foo/bar
{
  key Werks     : /moo/de_werks;
  @Consumption.filter: { selectionType: #SINGLE, defaultValue: '100', hidden }
  Group         : /moo/de_group;
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("decimals", () => {
    const cds = `
define abstract entity footbar2
{
  key context : abap.dec(13,3);
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("test performance", () => {
    const cds = `
define view zc_myview
  as select from zmytable as ztab

{
  key ztab.f1,
      ztab.f2,

      case
      when ztab.Category = '1'
      then concat('Name',
           concat_with_space(',',concat('Street',concat_with_space(',',
           concat('City',concat_with_space(',',concat('Country',concat_with_space(',',
           'PostalCode',1)),1)),1)),1))

      when ztab.Category = '2'
      then concat('Name',
           concat_with_space(',',concat('Street',concat_with_space(',',
           concat('City',concat_with_space(',',concat('Country',concat_with_space(',',
           'PostalCode',1)),1)),1)),1))
      end  as Address1,

      case
      when ztab.Category = '1'
      then concat('Name',
           concat_with_space(',',concat('Street',concat_with_space(',',
           concat('City',concat_with_space(',',concat('Country',concat_with_space(',',
           'PostalCode',1)),1)),1)),1))

      when ztab.Category = '2'
      then concat('Name',
           concat_with_space(',',concat('Street',concat_with_space(',',
           concat('City',concat_with_space(',',concat('Country',concat_with_space(',',
           'PostalCode',1)),1)),1)),1))
      end  as Address2,

      ztab.f3
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("cast and arithmetics", () => {
    const cds = `
define view foo as select distinct from bar {
  key field1,
  cast( field2 as abap.int4 ) + 1 as blah,
  _Text
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("Function in WHERE", () => {
    const cds = `
define view entity sdf as select from fasdfs
{
  key uuid         as UUID,
      requested_by as RequestedBy
}
where TSTMP_SECONDS_BETWEEN( foo, TSTMP_CURRENT_UTCTIMESTAMP(), 'FAIL' ) <= 31622400
`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("define custom entity", () => {
    const cds = `
define custom entity /foo/sdf
{
  key statu : /foo/sdfff;
      txt   : char40;
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("root view entity provider contract as projection", () => {
    const cds = `
define root view entity I_FOO
  provider contract transactional_interface
  as projection on R_sdf as FooBar
{
  key Field1,
      Field2
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("redirected to", () => {
    const cds = `
define view entity I_foo1 as projection on I_foo2
{
  key     Field1,
          _Foo : redirected to I_sdfsd,
          _Bar : redirected to parent I_sdfsds
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("mod", () => {
    const cds = `
define view zsdfsd as select from Blah as foo {
  mod(foo.Name, 10) as sdfsdf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("union", () => {
    const cds = `
@Metadata.ignorePropagatedAnnotations: true
define view entity ZCDS_union as select from ztopfoo {
    field1 as something
} union select from ztopfoo {
    field1 as something
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("no squiggle brackets, distinct key", () => {
    const cds = `
define view YFOOBAR as
  select distinct key kunnr
  from knvk
  where yyview <> ''
`;
    const file = new MemoryFile("yfoobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("more without squiggle brackets", () => {
    const cds = `
define view YINVOICES
    as select
    key invoicenumber,
    key invoiceline,
        cast ( invoicedate as abap.char(8) ) as invoiceDate,
        ordername,
        ordernumber,
        pdfoutput
  from ysdfsdfsdf
`;
    const file = new MemoryFile("yinvoices.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("extend view entity", () => {
    const cds = `
extend view entity zfoobar with
{
  employ.zztitle_zem,
  employ.zzcountry_zem
}
`;
    const file = new MemoryFile("zfoobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("extend view", () => {
    const cds = `
@AbapCatalog.sqlViewAppendName: 'ZESLSDCITM'
@EndUserText.label: 'Sales document item addit. fields'
extend view I_SalesDocumentItem with ZE_SalesDocItem
  {
    vbkd.bstdk as PurchaseOrderByCustomerDate,
    vbak.bstnk as PurchaseOrderByCustomer2
  }`;
    const file = new MemoryFile("ze_salesdocitem.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("non seven bit ascii", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
@EndUserText.label: 'Äsdfsdf0123'
define view zhvamfoocust as select from zhvam_cust {
  key foo as sdfdsf
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("join", () => {
    const cds = `define view zI_CDS
  as select from a
    left outer join b
      on a.f1 = b.f1
        and not b.f2 = 'X'
{
  key a.foo
}`;
    const file = new MemoryFile("zi_cds.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("parse it, dont crash", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZADCOSET_ITRSCO'
@AbapCatalog.preserveKey: true
@AccessControl.authorizationCheck: #NOT_REQUIRED
@EndUserText.label: 'Rep. obj. of Tr. Request for Code Search'

define view ZADCOSET_I_TransportSrcCodObj
  as select from e071  as TransportObject
    inner join   tadir as Object on  TransportObject.pgmid    = Object.pgmid
                                 and TransportObject.object   = Object.object
                                 and TransportObject.obj_name = Object.obj_name
{
  key TransportObject.trkorr   as Request,
  key TransportObject.pgmid    as ProgramId,
  key TransportObject.object   as ObjectType,
  key TransportObject.obj_name as ObjectName,
      Object.devclass          as DevelopmentPackage,
      Object.author            as Owner,
      Object.created_on        as CreatedDate
}
where
       TransportObject.obj_name not like '______________________________VC'
  and  Object.pgmid             = 'R3TR'
  and  Object.delflag           = ''
  and(
       Object.object            = 'CLAS'
    or Object.object            = 'INTF'
    or Object.object            = 'PROG'
    or Object.object            = 'FUGR'
    or Object.object            = 'TYPE'
    or Object.object            = 'DDLS'
    or Object.object            = 'DCLS'
    or Object.object            = 'DDLX'
    or Object.object            = 'BDEF'
    or Object.object            = 'XSLT'
  )

union

select from  e071                       as TransportObject
  inner join tadir                      as Object on  TransportObject.pgmid    = Object.pgmid
                                                  and TransportObject.object   = Object.object
                                                  and TransportObject.obj_name = Object.obj_name
  inner join ZADCOSET_I_SearchableTable as Tabl   on Object.obj_name = Tabl.ObjectName
{
  key TransportObject.trkorr   as Request,
  key TransportObject.pgmid    as ProgramId,
  key Tabl.ObjectType,
  key TransportObject.obj_name as ObjectName,
      Object.devclass          as DevelopmentPackage,
      Object.author            as Owner,
      Object.created_on        as CreatedDate

}
where
      Object.pgmid   = 'R3TR'
  and Object.delflag = ''
  and Object.object  = 'TABL'

union all

select from e071 as TransportObject
{
  key TransportObject.trkorr   as Request,
  key TransportObject.pgmid    as ProgramId,
  key TransportObject.object   as ObjectType,
  key TransportObject.obj_name as ObjectName,
      ''                       as DevelopmentPackage,
      ''                       as Owner,
      cast( '' as abap.dats )  as CreatedDate
}
where
  (
         TransportObject.pgmid    = 'LIMU'
    and(
         TransportObject.object   = 'FUNC'
      or TransportObject.object   = 'METH'
      or TransportObject.object   = 'REPS'
      or TransportObject.object   = 'CLSD'
      or TransportObject.object   = 'CPUB'
      or TransportObject.object   = 'CPRO'
      or TransportObject.object   = 'CPRI'
      or TransportObject.object   = 'CINC'
    )
  )
  and    TransportObject.obj_name not like '______________________________VC'
`;
    const file = new MemoryFile("zadcoset_i_transportsrccodobj.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("EXCEPT set operator between selects", () => {
    const cds = `define view entity Test as select from SrcA
  association [1..1] to I_X as _X on SrcA.ID = _X.ID
{ key _X.UUID, key Material, key StorageLocation }
except select from SrcB
  association [1..1] to I_X as _X on SrcB.ID = _X.ID
{ key _X.UUID, key _Y.Material, key _Y.StorageLocation }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("INTERSECT set operator between selects", () => {
    const cds = `define view Test as select from SrcA { key A }
intersect select from SrcB { key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("division and arithmetics", () => {
    const cds = `define view zsdfds as select from zaaaa {
  key mandt,
  key hello,
      division((value * amount), 1000, 2) as total
}
`;
    const file = new MemoryFile("zsdfds.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("count and group", () => {
    const cds = `define view zsdfds as select from tab {
  tab.field1,
  tab.field2,
  count(*) as counter
} group by tab.field1, mseg.field2
`;
    const file = new MemoryFile("zsdfds.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("unit_conversion", () => {
    const cds = `define view zsdfds as select from tab {
  tab.field1,
  unit_conversion(
    quantity => tab.brgew,
    source_unit => tab.gewei,
    target_unit => cast('KG' as abap.unit) ) as weight_kg
}
`;
    const file = new MemoryFile("zsdfds.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("more arithmetics", () => {
    const cds = `define view zsdfds as select from tab {
  tab.field1,
  (1 - division(head_pos.net_sales, head_pos.kzwi1, 4)) * 100
}
`;
    const file = new MemoryFile("zsdfds.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("more arithmetics 2", () => {
    const cds = `define view zsdfds as select from tab {
  tab.field1,
  division(p_terms.payterm1_value, 100, 4) * head_pos.bill_amount as payterm1_amount
}
  `;
    const file = new MemoryFile("zsdfds.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("large join", () => {
    const cds = `
define view /FOO/BAR
 as select from zfoo as c1
 inner join zfoo as c2
 on c1.atnam = 'ASDF'
 and c2.atnam =  'ASDF'
 inner join zfoo as c3
 on c3.atnam = 'ES1'
 inner join zfoo as c4
 on c4.atnam = 'ES2'
 inner join zfoo as c5
 on c5.atnam = 'ASDF'
 inner join zfoo as c6
 on c6.atnam = 'ASDF'
 inner join zfoo as c7
 on c7.atnam = 'ASDF'
 inner join zfoo as c8
 on c8.atnam = 'ASDF'
 inner join zfoo as c9
 on c9.atnam = 'ASDF'
 inner join zfoo as c10
 on c10.atnam = 'ASDF'
 inner join zfoo as c11
 on c11.atnam = 'ASDF'
 inner join zfoo as c12
 on c12.atnam = 'ASDF'
 inner join zfoo as c13
 on c13.atnam = 'ASDF'
 inner join zfoo as c14
 on c14.atnam = 'ASDF'
 inner join zfoo as c15
 on c15.atnam = 'ASDF'
 inner join zfoo as c16
 on c16.atnam = 'ASDF'
  inner join zfoo as c17
 on c17.atnam = 'ASDF'
  inner join zfoo as c18
 on c18.atnam = 'ASDF'
  inner join zfoo as c19
 on c19.atnam = 'ASDF'
   inner join zfoo as c20
 on c20.atnam = 'ASDF'
   inner join zfoo as c21
 on c21.atnam = 'ASDF'
   inner join zfoo as c22
 on c22.atnam = 'ASDF'
 inner join zfoo as c23
 on c23.atnam = 'ASDF'
 inner join zfoo as c24
 on c24.atnam = 'ASDF'
{
  c1.a1 as a1,
  c1.a2 as a2,
  c2.a3 as a3
}
`;
    const file = new MemoryFile("zsdfds.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("define table function", () => {
    const cds = `
@EndUserText.label: 'Foobar'
define table function ymoofunc with parameters p_anp : zanp, p_prevanp : zprevanp
returns {
  mandt : abap.clnt;
  foods : zmmooo;
  moods : abap.char( 50 );
}
implemented by method zcl_bar=>dsffdsfd;
`;
    const file = new MemoryFile("ymoofunc.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("allstars", () => {
    const cds = `define view zsdfds as select from tab {
*
}
`;
    const file = new MemoryFile("zsdfds.ddls.asddls", cds);

    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("annotation slash", () => {
    const cds = `
define root custom entity /foo/bar
{
  key Werks     : /moo/de_werks;
  @Semantics.businessDate.from/to
  Group         : /moo/de_group;
}`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("shorthand", () => {
    const cds = `define view moo as select * from bar;`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("view parameter annotation", () => {
    const cds = `
define view moo with parameters
@Environment.systemField: #SYSTEM_DATE
p_system_date : syst_datum

as select from ztab as a
{
key a.objid as Obj,
    a.mc_stext as Text
};
`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("define custom entity with composition", () => {
    const cds = `
define root custom entity ZCE_PRODUCT_READ
{
  key ProductId : abap.char(10);
  _ProductReviews        : composition [0..*] of ZCE_PRODUCT_REVIEWS;
}

`;
    const file = new MemoryFile("zce_product_read.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it.skip("define custom entity with association", () => {
    const cds = `
define root custom entity ZCE_PRODUCT_READ
{
  key ProductId : abap.char(10);
  _Product    : association to parent ZCE_PRODUCT_READ on  $projection.ProductId   = _Product.ProductId;
}

`;
    const file = new MemoryFile("zce_product_read.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("cast with arithmetics", () => {
    const cds = `
define view entity ZI_TaxItem
  as select from I_TaxItem
  {
    key CompanyCode,
    key AccountingDocument,
    key FiscalYear,
    key TaxItem,
        TaxCode,
        @Semantics.amount.currencyCode: 'CompanyCodeCurrency'
        cast( cast( cast( TaxRate as abap.dec( 11, 2 ) ) / 10  as abap.dec(11,2) ) as abap.curr( 23, 2 ) ) as TaxRate,
        GLAccount,
        CountryCurrency
  }
`;
    const file = new MemoryFile("zi_taxitem.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("projection with namespace and where", () => {
    const cds = `
define root view entity /foo/c_bar
  as projection on /foo/i_moo
{

  key Type,
      Description

}
where
  SomeThing is initial
`;
    const file = new MemoryFile("#foo#c_bar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("projection with key", () => {
    const cds = `
define root view entity /foo/c_bar
  provider contract transactional_query
  as projection on /foo/i_bar
{
  key ObjectType,
  _Texts.Description : localized
}
`;
    const file = new MemoryFile("#foo#c_bar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("custom entity with association", () => {
    const cds = `
define custom entity /foo/i_bar
{
  key state       : abap.char(1);
      foobar      : abap.string(1000);
      _ObjectBase : association to parent /foo/i_base on  $projection.id    = _ObjectBase.id
                                                          and $projection.state = _ObjectBase.state;
}
`;
    const file = new MemoryFile("#foo#i_bar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("cds parameters", () => {
    const cds = `
define view entity /foo/bar
  as select from DDCDS_CUSTOMER_DOMAIN_VALUE
                 ( p_domain_name : '/FOO/MOO' )
  association [1] to DDCDS_CUSTOMER_DOMAIN_VALUE_T as _ValueText on  $projection.DomainName    = _ValueText.domain_name
                                                                 and $projection.ValuePosition = _ValueText.value_position
                                                                 and $projection.Value         = _ValueText.value_low
                                                                 and _ValueText.language       = $session.system_language
{
  key domain_name                                                   as DomainName,
  key value_position                                                as ValuePosition,
      value_low                                                     as Value,
      _ValueText( p_domain_name : '/FOO/MOO' ).text as Text
}

`;
    const file = new MemoryFile("#foo#i_bar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("another test", () => {
    const cds = `
define view entity /foo/bar as select from /moo/sdf
{
  key keyfield,
      case something when '0000000000' then ''
                       else /moo/sdf._something.more end,
      another
}`;
    const file = new MemoryFile("#foo#bar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("projection with virtual", () => {
    const cds = `
define root view entity /foo/bar as projection on /foo/moo
{
  key     LogID,
  virtual sometext : abap.string
}
`;
    const file = new MemoryFile("#foo#bar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("projection as localized", () => {
    const cds = `
define view entity ZACB_C_Label as projection on ZACB_I_Label
{
  key LabelId,
  LabelColor,
  _ConfignDeprecationCodeText.ConfignDeprecationCodeName as ConfigurationDeprecation_Text : localized,
  _LabelText : redirected to composition child ZACB_C_LabelText
}
`;
    const file = new MemoryFile("zacb_c_label.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("cross join", () => {
    const cds = `
define view entity /foo/moo
  as select from /foo/foo1 as foo1
    cross join   /foo/foo2 as foo2
{
  key foo1.field1,
      foo2.field2
}`;
    const file = new MemoryFile("#foo#moo.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("abap typed literals (abap.int4'1', abap.char(10)'hello', abap.sstring'...')", () => {
    const cds = `define view Test as select from src {
  abap.int4'1' as CountField,
  abap.char'X' as FlagField,
  abap.char(10)'hello' as TextLiteral,
  abap.sstring'[A-Za-z0-9]' as PatternLiteral,
  replace_regexpr( pcre => abap.sstring'X', value => A, with => abap.char'Z', result_length => abap.int1'15' ) as F
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("abap.char", () => {
    const cds = `
define view entity moo
  as select distinct from bar
{
  key foo1,
      bar as Short
}
where
  Valid = abap.char'X'
`;
    const file = new MemoryFile("moo.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("from without AS is okay", () => {
    const cds = `
@AbapCatalog.sqlViewName: 'zhvam2'
define view zhvam as select from t100 sdf
{
    sprsl as Sprsl,
    sdf.arbgb as Arbgb,
    msgnr as Msgnr,
    text as Text
}
`;
    const file = new MemoryFile("zhvam.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("double dash comment, without whitespace", () => {
    const cds = `
@AbapCatalog.sqlViewName: 'zhvam2'
define view zhvam as select from t100
{
    sprsl as Sprsl,
    text as Text--bar
}
`;
    const file = new MemoryFile("zhvam.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.not.equal(undefined);
  });

  it("field annotation with colon and boolean value", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from zhvam_cust {
  @Semantics.businessDate.from:true
  key valid_from as ValidityStartDate,
  @Semantics.businessDate.to:false
  valid_to as ValidityEndDate
};`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("field annotation with colon and enum value", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZSDF'
define view zhvamfoocust as select from zhvam_cust {
  @Consumption.filter.mandatory:true
  @Consumption.filter.selectionType:#SINGLE
  key mandt
};`;
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("SAP standard view with field annotations", () => {
    const cds = `@EndUserText.label: 'Business Partner Default Address'
@AbapCatalog.sqlViewName: 'IBPDEFADDR'
define view I_BusinessPartnerDefaultAddr
  as select from but020
    inner join   but021_fs on  but020.partner       = but021_fs.partner
                           and but020.addrnumber    = but021_fs.addrnumber
{
  key but020.partner as BusinessPartner,
      @Semantics.businessDate.from:true
      but020.addr_valid_from as ValidityStartDate,
      @Semantics.businessDate.to:true
      but020.addr_valid_to as ValidityEndDate
}`;
    const file = new MemoryFile("i_businesspartnerdefaultaddr.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("unary minus operator in CASE expression", () => {
    const cds = `define view Test as select from tab {
  cast( case when flag = 'X' then - amount else 0 end as mytype ) as result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("unary plus operator in CASE expression", () => {
    const cds = `define view Test as select from tab {
  case when flag = 'X' then + amount else 0 end as result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("complex CASE with unary minus and preserving type", () => {
    const cds = `@AbapCatalog.sqlViewName: 'ZTEST'
define view Test as select from tab1 as T1
  inner join tab2 as T2 on T2.id = T1.id
{
  @Semantics.currencyCode: true
  T1.currency,
  @Semantics: { amount : { currencyCode: 'currency'} }
  cast( case when T2.flag = 'X' and T1.run is not initial and T1.run is not null
    then - T1.amount
    else 0
  end as mytype preserving type ) as CutbackAmount
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("unary minus with field path expression", () => {
    const cds = `define view Test as select from tab {
  case when 1 = 1 then - tab.field1 else tab.field2 end as result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("multiple unary operators in same view", () => {
    const cds = `define view Test as select from tab {
  case when flag = 'X' then - amount1 else 0 end as result1,
  case when flag = 'Y' then + amount2 else 0 end as result2,
  case when flag = 'Z' then - amount3 else + amount4 end as result3
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("define hierarchy with parent child hierarchy syntax", () => {
    const cds = `define hierarchy I_MyHierarchy
  as parent child hierarchy (
    source I_OrgUnit
    child to parent association _Parent
    start where IsRoot = 'X'
    siblings order by OrgUnitName ascending
    multiple parents allowed
  )
{
  key NodeID,
  ParentNodeID,
  HierarchyLevel
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("two annotations concatenated on same line without space", () => {
    const cds = `@AbapCatalog.preserveKey:true@AbapCatalog.compiler.compareFilter:true
define view ZTestView as select from ztable {
  key field1
}`;
    const file = new MemoryFile("ztestview.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("decimal literal in cast", () => {
    const cds = `define view Test as select from tab {
  cast( 0.00 as abap.dec(15,2) ) as Amount
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("parenthesized arithmetic as operand in CASE then", () => {
    const cds = `define view Test as select from tab {
  case when flag = 'X'
    then division(A,B,3) + (C - ((division(D,E,3)) * F))
    else 0
  end as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("deeply nested parenthesized arithmetic (8 levels)", () => {
    const cds = `define view Test as select from tab {
  (((((((( A + B )))))))) as DeepNested
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("LEFT OUTER TO MANY join", () => {
    const cds = `define view Test as select from T1
    left outer to many join T2 as t2 on t2.id = T1.id
{
  key T1.field1
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("annotation with null value", () => {
    const cds = `define view Test as select from tab {
  key f1,
      @ObjectModel.foreignKey.association: null
  key f2
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("cast with parenthesized case expression", () => {
    const cds = `define view Test as select from tab {
  cast((
    case when A = 0 then B else C end
  ) as my_type) as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("cast with parenthesized function expression", () => {
    const cds = `define view Test as select from tab {
  cast((concat(concat(a, b), c)) as my_type) as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("path filter on association field in cast", () => {
    const cds = `define view Test as select from tab
  association [0..*] to I_Text as _Text on $projection.ID = _Text.ID
{
  cast(_Text[1: Language = $session.system_language].TextDesc as my_type) as TextDesc
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("chained path filters with multi-line condition", () => {
    const cds = `define view Test as select from tab {
  WBSElement._ProfitCenter[1: ValidityEndDate >= $session.system_date
    and ValidityStartDate <= $session.system_date ]._Text[1: Language = $session.system_language].ProfitCenterName as ProfitCenterName
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("CASE with arithmetic expression (-1)*field in THEN", () => {
    const cds = `define view Test as select from tab {
  case when Status = 'X' then (-1)*Amount
       else Amount
  end as SignedAmount
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("deeply nested parenthesized CASE in ELSE clause (8 levels)", () => {
    const cds = `define view Test as select from tab {
  case when A = '00' and B = '00' and C = '00' and D = 0 then '00' else
  ( case when A <> '00' then A else
  ( case when B <> '00' then B else
  ( case when C <> '00' then C else
  ( case when D < 7 then '05' else
  ( case when D >= 7 and D < 14 then '10' else
  ( case when D >= 14 and D < 21 then '11' else
  ( case when D >= 21 and D < 28 then '12' else
  ( case when D >= 28 then '13' else '00' end )
  end )
  end )
  end )
  end )
  end )
  end )
  end )
  end as Status
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("fltp_to_dec function with AS type argument", () => {
    const cds = `define view Test as select from tab {
  fltp_to_dec( Quantity as abap.dec(13,3) ) as Quantity
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("annotation with #(string) value", () => {
    const cds = `@AccessControl.personalData.blocking: #('TRANSACTIONAL_DATA')
define view Test as select from tab { key Field }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("path filter without integer prefix (condition only)", () => {
    const cds = `define view Test as select from tab {
  _SetHeader._SetHeaderText[ Language = $session.system_language ].SetDescription as ActivityTypeGroupName
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("path filter with join type redirect [inner]", () => {
    const cds = `define view Test as select from tab {
  _PTRSmallBusiness[inner].Supplier
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("parameterized association in CASE WHEN condition", () => {
    const cds = `define view Test as select from tab {
  case
    when _Assoc( P_Currency:$parameters.P_Currency ).Amount = 0
    then 0
    else 1
  end as Val
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("aggregate with arithmetic operator as element (sum*(-1))", () => {
    const cds = `define view Test as select from tab {
  sum(Amount)*(-1) as NegAmount,
  cast(sum(TaxAmount)*(-1) as mytype) as NegTaxAmount
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("annotation with negative number value", () => {
    const cds = `@Consumption.defaultValue: -30
define view Test as select from tab { Field }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("annotation with negative float value", () => {
    const cds = `@Semantics.valueRange.minimum: -100.000000
define view Test as select from tab { Field }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("string with em-dash (U+2013) in annotation label", () => {
    const cds = "@EndUserText.label: 'Billing Item \u2013 Cube'\ndefine view Test as select from tab { Field }";
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("CASE THEN with aggregate and arithmetic (sum * -1)", () => {
    const cds = `define view Test as select from tab {
  case Field
    when 'L' then sum(Amount)
    when 'S' then sum(Amount) * -1
    else sum(Amount)
  end as SignedAmount
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("path filter with integer cardinality and join type [1:left outer]", () => {
    const cds = `define view Test as select from tab {
  cast(dd07t[1:left outer].ddtext as mytype) as TextName
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("datasource alias named 'virtual' does not conflict with VIRTUAL keyword", () => {
    const cds = `define view Test as select from P_Source as virtual
{
  key virtual.UUID,
  virtual.Material,
  virtual.Plant
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("enum fixed value with dotted string literal (#enum.'value')", () => {
    const cds = `define view Test as select from src { key src.Field }
where active = #icl_active.'A'`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("CASE THEN value with cast followed by arithmetic operator (cast(x) * -1)", () => {
    const cds = `define view Test as select from src {
  case when src.Dir = 'SELL'
       then cast( case when src.D < src.D2 then 1 else 0 end as mytype ) * -1
       else cast( case when src.D < src.D2 then 1 else 0 end as mytype )
  end as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("cast with arithmetic expression inside (cast(a * b as type))", () => {
    const cds = `define view Test as select from src {
  cast( src.A * src.B as mytype ) as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("cast with function * constant inside (cast(division() * 100 as type))", () => {
    const cds = `define view Test as select from src {
  cast(division(src.A, src.B, 3) * 100 as mytype) as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("aggregate with string literal argument (max(''))", () => {
    const cds = `define view Test as select from tab {
  max('') as EmptyStr,
  max('X') as FlagField
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("aggregate with inline type cast (avg(field AS type))", () => {
    const cds = `define view Test as select from tab {
  avg(Field as abap.dec(21, 6)) as AvgField,
  sum(OtherField as abap.dec(21, 6)) as SumField
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("nested parenthesized join as data source", () => {
    const cds = `define view Test as select from(
    (
      T1 as t1 inner join T2 as t2 on t2.id = t1.id
    )
    inner join T3 on T3.id = t1.id
  )
{ key Field }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("table function with annotations on return fields", () => {
    const cds = `define table function P_Test
  with parameters
    @Environment.systemField: #CLIENT
    P_Client : abap.clnt
returns {
  SAPClient : abap.clnt;
  @Semantics.quantity.unitOfMeasure: 'Unit'
  @DefaultAggregation: #SUM
  Reading   : abap.dec( 28, 5 );
  @Semantics.unitOfMeasure: true
  Unit      : myunit;
}
implemented by method CL_TEST=>METHOD;`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });


  it("table function returns on new line", () => {
    const cds = `define table function V_TabFunc returns
{
  col: abap.int4;
}
implemented by method CL_IMPL=>METHOD`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("extend view with union suffix", () => {
    const cds = `extend view Base with Ext
  { c as c3, d as c4 }
union
  { f as c3, g as c4 }
union all
  { k as c3, l as c4 };`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("extend view entity with group by suffix", () => {
    const cds = `extend view entity BaseView with
{
  src.connid,
  sum(src.distance) as sum_dist
}
group by src.connid;`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("extend view with paren union body", () => {
    const cds = `extend view entity V with
    ( { a.f1 } union all { b.f1 } )
    union
    ( { c.f1 } )`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("extend view with bind aspect", () => {
    const cds = `extend view entity V with
  bind aspect Asp(f => src.field) as al
{
  include al.f as g
}`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("define transient root view entity projection", () => {
    const cds = `define transient root view entity V
  provider contract transactional_query
  as projection on Base
{ key id }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("composition of exact one to exact one", () => {
    const cds = `define root abstract entity V
{
  key k : abap.char(20);
  _child : composition of exact one to exact one Child;
}`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("redefine association with cardinality in filter brackets", () => {
    const cds = `define root view entity V as projection on Base
  redefine association _a[ exact one to one : k = 'F'] as _b redirected to Target
{ key k }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy directory after period clause", () => {
    const cds = `define hierarchy H with parameters p : dats
as parent child hierarchy(
  source S child to parent association _Parent
  period from vf to vt valid from $parameters.p to $parameters.p
  directory _Dir filter by OrgId = $parameters.p
  siblings order by Name
)
{ key NodeId }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("table entity include signature only then excluding", () => {
    const cds = `define table entity T { key f : abap.char(3); include Asp.* signature only excluding { f2, f3 }; }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("association of many to many with default filter", () => {
    const cds = `define view entity V as select from T
  association of many to many T2 as _a on _a.f = T.f
    with default filter _a.s = 'A'
{ key f }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("count distinct with extra parens", () => {
    const cds = `define view entity V as select from T { count( distinct ( t.id ) ) as cnt }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("slash namespaced alias in source and element", () => {
    const cds = `define view entity V as select from T as /ns/alias
  association to T2 as /ns/Other on /ns/Other.id = /ns/alias.id
{ key /ns/alias.f as g }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("slash namespaced association alias", () => {
    const cds = `define view entity V as select from T { x as /abc/association }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("slash namespaced view name", () => {
    const cds = `define view /1BS/SADL_QE_TEST_VIEW as select from /1bs/test_table { key /1bs/key }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("union all on bare select three branches", () => {
    const cds = `define view V as select from A { key a }
union all select from B { key b } where x = 'Y'
union all select from C { key c }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("deeply nested paren union", () => {
    const cds = `define view entity V as
  ( ( select from A { key id } ) except ( select from B { key id } ) )
  union
  ( select from C { key id } )`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("hash function call in annotation", () => {
    const cds = `@A.b: { toleranceRangeLowValue: #(max(TotalPrice)) }
define view entity V as select from T { key id }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("scientific notation in where condition", () => {
    const cds = `define view V as select from T { key id } where x >= 1.00e+00`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("include keyword used as field name in element list", () => {
    const cds = `define view V as select from T { include as include, fullname as fullname }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("bind aspect in define projection", () => {
    const cds = `define root view entity V as projection on B
  bind aspect A(f => x) as asp
{ key k }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("double-quoted external name with escaped quote", () => {
    const cds = `define external entity V external name "NAME_WITH_""_ESCAPED" { key f : t; }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("block comment with double slash inside", () => {
    const cds = `define view V /*//->NOTE: ignore
T as T */ as select from T { key id }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("external entity with parameters and external names", () => {
    const cds = `define external entity V external name X
with parameters P_A : abap.char(10), P_B : mytype external name "P_EXT"
{ key f : t; }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("define view union after where clause", () => {
    const cds = `define view entity V as select from T { key a } where x = 'A'
union all
( select from T2 { key b } where y = 'B' )`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("cast sci notation float literal", () => {
    const cds = `define view entity V as select from T { cast(0.0E+00 as abap.fltp) as f }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("case with string selector", () => {
    const cds = `define view entity V as select from T { cast(case 'GC' when 'X' then 'Y' else 'Z' end as abap.char(5)) as f }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("redirected to with parameters call", () => {
    const cds = `define root view entity V as projection on Base { key A, _dep : redirected to Target(p : 'val') }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.acds", cds))).to.be.instanceof(ExpressionNode);
  });

  it("double operator in arithmetic (A + + B, A + -B)", () => {
    const cds = `define view Test as select from t {
  cast(A + + B as mytype) as F1,
  cast(A + -B as mytype) as F2
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("composition of exact one to many", () => {
    const cds = `define root view entity Test as select from tab
  composition of exact one to many I_Text as _Text
{ key Field }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("composition of one to many", () => {
    const cds = `define view Test as select from tab
  composition of one to many I_Text as _Text
{ key Field }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("composition of numeric cardinality [0..*]", () => {
    const cds = `define view Test as select from tab
  composition of [0..*] I_Text as _Text
{ key Field }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("LIKE ESCAPE in WHERE clause", () => {
    const cds = `define view Test as select from t { key Field }
where Field like 'ACDOC@_%' escape '@'`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("aggregate with path filter argument (max(assoc[filter].field))", () => {
    const cds = `define view Test as select from a {
  max(a._Item[FinancialAccountType = 'D'].Customer) as Customer,
  max(a._Item[1: FinancialAccountType = 'D'].PaymentTerms) as PaymentTerms
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("aggregate with ALL keyword (sum( all Field ))", () => {
    const cds = `define view Test as select from a {
  key cast(sum( all ErrorCounter ) as abap.int8) as ErrorCount,
  cast(count( distinct A ) as abap.int8) as ACount
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("zero-argument function utcl_current()", () => {
    const cds = `define view Test as select from tab {
  key Field,
  utcl_current() as UtclTimestamp
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("condition comparison with parenthesized function call on right side (field >= (function()))", () => {
    const cds = `define view Test as select from src {
  case when src.Qty >= (division(src.A, 100, 3))
       then 1 else 0 end as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("define view with column alias list", () => {
    const cds = `define view I_Test(
    SourceDocument,
    SourceDocumentItem,
    ConditionType
  )
  as select from SomeTable
{
  key cast(PurchasingDocument as awref) as SourceDocument,
  key field2 as SourceDocumentItem,
      field3 as ConditionType
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy with parameterized source and orphans ignore clause", () => {
    const cds = `define hierarchy I_Test
  with parameters P_Key: kokrs, P_Group: setnamenew
  as parent child hierarchy(
    source I_Source(P_Key: $parameters.P_Key, P_Group: $parameters.P_Group)
    child to parent association _Child
    start where SetClass = '0101' and SetSubClass = $parameters.P_Key
    siblings order by SetClass, SetSubClass
    multiple parents allowed
    orphans ignore
    cycles breakup
  )
{
  key SetClass,
  key SetSubClass,
      ChildSetClass
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy field list with $node pseudo-field path", () => {
    const cds = `define hierarchy I_Test
  as parent child hierarchy(
    source I_Source
    child to parent association _Parent
  )
{
  key ID,
  $node.node_id         as NodeID,
  $node.parent_id       as ParentID,
  $node.hierarchy_level as Level
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("WHERE clause with NOT followed by parenthesized condition group", () => {
    const cds = `define view Test as select from tab { key Field }
where Status = 'C'
     or not(
        (
          Date >= $session.system_date
        )
        or(
          Date = '00000000'
        )
      )`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("association with WITH DEFAULT FILTER clause", () => {
    const cds = `define view Test as select from tab as _T
association [0..1] to I_Text as _Text on $projection.ID = _Text.ID
                                     with default filter _Text.Language = $session.system_language
{ key _T.field, _Text }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("GROUP BY with parameterized association path", () => {
    const cds = `define view Test
  with parameters P_Key: sydate, P_Type: mytype
  as select from src( P_Key: :P_Key )
{
  key Field1,
  sum(Amount) as Amount
}
group by
  Field1,
  _Assoc( P_Key: :P_Key, P_Type: :P_Type ).ReportingPeriod,
  _Assoc( P_Key: :P_Key, P_Type: :P_Type ).ReportingYear`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("association path filter with join-type and WHERE condition", () => {
    const cds = `define view Test as select from Src {
  key Field1,
  _Descriptions[ 1: left outer where ( Language = $session.system_language ) ].Name as Name
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("function argument as parenthesized expression", () => {
    const cds = `define view Test as select from Src {
  key Field1,
  concat(( concat_with_space(A, B, 2) ), 'suffix') as Combined
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("CASE THEN with unary minus applied to parenthesized expression", () => {
    const cds = `define view Test as select from Src {
  key Field1,
  case
    when DocType = 'G'
    then -(TaxAmount)
  end as NegatedField
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("$extension.* wildcard field in field list", () => {
    const cds = `define view Test as select from Src {
  key Field1,
  Field2,
  $extension.*
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy SIBLINGS ORDER BY with qualified source-prefixed field name", () => {
    const cds = `define hierarchy Test
  with parameters P_Usage : mytype, P_Header : mytype
  as parent child hierarchy(
    source Src
    child to parent association _Tree
    start where
          Src.UsageField = :P_Usage
      and Src.HeaderField = :P_Header
    siblings order by
      Src.SortField
    multiple parents allowed
  )
{
  key $node.hierarchy_rank as HierarchyRank
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("identifier directly preceding string literal without space (e.g. else'')", () => {
    const cds = `define view Test as select from Src {
  key Field1,
  case when Field1 is not null then
    case when Field2 > 0 then 'X' else'' end
  else ''
  end as MyField
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("FROM with parenthesized join chain as primary source", () => {
    const cds = `define view Test
  as select from(
    SrcA as a
    cross join SrcB as b
  )
  left outer to one join SrcC as c on c.id = a.id
{
  key a.Field1
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("inner one to many join cardinality", () => {
    const cds = `define view Test as select from SrcA
  inner one to many join SrcB on SrcA.id = SrcB.id
{
  key SrcA.Field1
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("inner one to one join cardinality", () => {
    const cds = `define view entity Test as select from SrcA
  inner one to one join SrcB as Alias on SrcA.id = SrcB.id
{
  key SrcA.Field1
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("left outer many to one / one to one / many to many join cardinalities", () => {
    const cds = `define view entity Test as select from SrcA
  left outer many to one join SrcB as _B on SrcA.id = SrcB.id
  left outer one to one join SrcC as _C on SrcA.id = SrcC.id
  left outer many to many join SrcD as _D on SrcA.id = SrcD.id
{ key SrcA.Field1 }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("parenthesized join sub-expression as join target", () => {
    const cds = `define view Test
  as select from Src left outer join (SubA as s join SubB b on s.id = b.id and s.type = b.type)
    on Src.id = s.id
{
  key Src.Field1
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("decimal numbers in arithmetic expressions", () => {
    const cds = `define view Test as select from Src {
  key Field1,
  cast(FieldA as abap.fltp) * 100.00 / cast(FieldB as abap.fltp) as Percentage
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("CASE with parenthesized field as case key", () => {
    const cds = `define view Test as select from Src {
  key Field1,
  case (AllocationSetType)
    when '3' then ''
    when '4' then ''
    else SomeField
  end as MyField
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("left outer many to exact one join cardinality", () => {
    const cds = `define view Test as select from Src
    left outer many to exact one join Other on Src.ID = Other.ID
{
  key Src.Field1
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("CASE with arithmetic expression as case key", () => {
    const cds = `define view Test as select from Src {
  key Field1,
  case length(FieldA) * 10 + length(FieldB)
    when 44 then concat(FieldA, FieldB)
    when 43 then concat_with_space(FieldA, FieldB, 1)
  end as ComputedField
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy with DIRECTORY clause", () => {
    const cds = `define hierarchy TestHier
  with parameters P_UUID : some_uuid
  as parent child hierarchy(
    source SrcView
    child to parent association _Parent
    directory _Assoc filter by
      UUID = $parameters.P_UUID
    siblings order by
      OrgID
    orphans root
  )
{
  key UUID,
  OrgID,
  $node.node_id as HierarchyNode
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("tab-indented CDS fields", () => {
    // Tabs must be treated as whitespace by the lexer (not included in token strings)
    const cds = "define root view entity I_TabTest\n\tprovider contract transactional_interface\n\tas projection on I_Src as Doc\n{\t\n\tkey UUID,\n\tField1,\n\t_Child: redirected to composition child I_ChildTP\n}";
    const file = new MemoryFile("foobar.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("parameters select with negative integer values", () => {
    const cds = `
define view I_PlndView
  as select from I_PlndSource( P_StartDate: -11, P_EndDate: 6 ) as src
{
  key src.Field
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy with nodetype and cache force clauses", () => {
    const cds = `
define hierarchy I_TestHierarchy
  with parameters P_Root : j_objnr
  as parent child hierarchy(
    source I_HierarchySrc
    child to parent association _Parent
    start where
      NodeID = $parameters.P_Root
    siblings order by
      NodeID
    nodetype HierarchyNodeType
    multiple parents allowed
    cache force
  )
{
  key NodeID,
  ParentID,
  NodeType
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("parameterized association path traversal in field list", () => {
    const cds = `
define view I_Test
  with parameters P_Key : sydate
  as select from I_Src as formula
{
  key formula.UUID,
      formula._Assoc( P_KeyDate : $parameters.P_Key ).SpecID as SpecID,
      formula._Stream( P_KeyDate : $parameters.P_Key )[ Scope = $parameters.P_Key ].StreamQty
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("decimal literal in cast", () => {
    const cds = `define view Test as select from tab {
  cast( 0.00 as abap.dec(15,2) ) as Amount
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("parenthesized arithmetic as operand in CASE then", () => {
    const cds = `define view Test as select from tab {
  case when flag = 'X'
    then division(A,B,3) + (C - ((division(D,E,3)) * F))
    else 0
  end as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("deeply nested parenthesized arithmetic (8 levels)", () => {
    const cds = `define view Test as select from tab {
  (((((((( A + B )))))))) as DeepNested
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("long dotted path traversal does not OOM (star → starPrio regression)", () => {
    // CDSPrefixedName used star(segment) which caused exponential parser states for
    // long association paths. This test guards against regression to O(2^N) behaviour.
    const cds = `define view Test as select from tab {
  _A._B._C._D._E._F._G._H._I._J._K._L._M._N._O._P as LongPath
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("backslash-escaped single quote in annotation string (lexer fix)", () => {
    const cds = `@EndUserText.label: 'Days\\' Supply'
define view Test as select from src { key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("block comment starting with /* immediately before content (cds_lexer fix)", () => {
    const cds = `/*! comment */
define view Test as select from src { key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy with MULTIPLE PARENTS NOT ALLOWED", () => {
    const cds = `define hierarchy Test as parent child hierarchy (
  source src
  child to parent association _Parent
  start where Id = '1'
  siblings order by Id
  multiple parents not allowed
) { key Id }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("association with text cardinality (to exact one)", () => {
    const cds = `define view Test as select from src
  association to exact one Target as _Assoc on _Assoc.Id = src.Id
{ key A, _Assoc }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("composition of many", () => {
    const cds = `define view Test as select from src
  composition of many Child as _Child
{ key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("triply nested parenthesized JOIN source", () => {
    const cds = `define view Test as select from (((t1 join t2 on t1.id = t2.id) join t3 on t3.id = t1.id) join t4 on t4.id = t1.id) {
  key t1.Id
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("LIKE ESCAPE in condition", () => {
    const cds = `define view Test as select from tab {
  key Id
} where Name like '%foo%' escape '#'`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("define transient view entity as projection on with parameters and pre-body association", () => {
    const cds = `define transient view entity TestProj
  with parameters P1: type1
  as projection on Base
  association [0..1] to Target as _Assoc on _Assoc.Id = Base.Id
{
  key A,
  _Assoc
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("inner to many join type", () => {
    const cds = `define view Test as select from t1
  inner to many join t2 on t1.Id = t2.Id {
  key t1.Id
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("define custom entity with namespace types and semicolon-terminated fields", () => {
    const cds = `@ObjectModel.query.implementedBy: 'ABAP:CL_MY_QUERY'
define custom entity TestCustom {
  key KeyField: /ns/my_type;
  ValueField: /ns/other_type;
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("annotation value with #(dotted.path) expression", () => {
    const cds = `define view Test as select from src {
  @UI: { lineItem: [{ hidden: #(_Header.PartnerCnsldtnUnitIsHidden) }] }
  key A
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy with CACHE OFF", () => {
    const cds = `define hierarchy Test as parent child hierarchy (
  source src
  child to parent association _Parent
  start where Id = '1'
  siblings order by Id
  cache off
) { key Id }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("trailing comma after last field in element list", () => {
    const cds = `define view Test as select from src {
  key A,
  B,
  C,
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("view without DEFINE keyword (deprecated form)", () => {
    const cds = `@AbapCatalog.sqlViewName: 'CEFDITMAAAPPRVL'
view C_EarmarkedFundsItemA_Apprvl
  as select from C_EarmarkedFundsDocItemApprvl
{
  key EarmarkedFundsDocument,
  key EarmarkedFundsDocumentItem,
      CompanyCode
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy with DEPTH clause", () => {
    const cds = `define hierarchy I_FMEASuprordStrucHier
  with parameters
    P_HeaderUUID : plmt_fmea_node_guid
  as parent child hierarchy (
    source I_FMEASuprordStrucHierNode
    child to parent association _Parent
    start where FMEANodeReferenceUUID = $parameters.P_HeaderUUID
    siblings order by FMEANode
    depth 11
    multiple parents allowed
  )
{
  key FMEAHeaderUUID,
  key FMEANodeUUID,
  FMEANode
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("projection with parameter call on source (AS PROJECTION ON Src(P: $params.P))", () => {
    const cds = `define transient view entity C_Foo
  provider contract analytical_query
  with parameters
    P_A : sometype,
    P_B : sometype
  as projection on I_Bar(P_A: $parameters.P_A,
                         P_B: $parameters.P_B)
{
  key FieldA,
  FieldB
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("cast with alias and : localized annotation", () => {
    const cds = `define view entity C_Foo as projection on I_Bar {
  cast (Field as sometype preserving type) as AliasName : localized
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("RATIO_OF function with named arguments", () => {
    const cds = `define view C_Foo as select from Bar {
  cast( ratio_of(portion => NmbrInProcess, total => NmbrTotal) * HundredInPercent as sometype) as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("REPLACE_REGEXPR function with named arguments (pcre => ..., value => ..., with => ..., result_length => ...)", () => {
    const cds = `define view Test as select from t100 {
  replace_regexpr( pcre => '&1|&2|&3|&4|:|=',
                   value => text,
                   with => '',
                   result_length => 100
                 ) as ErrorMessageText
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("CURR_TO_DECFLOAT_AMOUNT function", () => {
    const cds = `define view C_Foo as select from Bar {
  cast(curr_to_decfloat_amount(Amount) / Count as sometype preserving type) as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("TIMS_IS_VALID function in case expression inside cast", () => {
    const cds = `define view C_Foo as select from Bar {
  cast(
    case tims_is_valid(CreationTime)
      when 1 then dats_tims_to_tstmp(Date, CreationTime, abap_system_timezone($session.client,'NULL'), $session.client, 'NULL')
      else dats_tims_to_tstmp(Date, FallbackTime, abap_system_timezone($session.client,'NULL'), $session.client, 'NULL')
    end as sometype) as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("string with standalone backslash (e.g. path-like value)", () => {
    const cds = `define view Test as select from src { key A }
where Path like 'C:\\\\temp'`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("association OF cardinality TO target form", () => {
    const cds = `define view Test as select from src
  association of [0..1] to Target as _Assoc on _Assoc.Id = src.Id
{ key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("cast alias with dotted type (CDSType before CDSName in colonType)", () => {
    const cds = `define view Test as select from src {
  cast(Amount as abap.dec(21,6)) as MyAmount : abap.dec(21,6)
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("composition with numeric cardinality before OF", () => {
    const cds = `define view Test as select from src
  composition [0..*] of Child as _Child
{ key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("element alias with redirected to composition child", () => {
    const cds = `define view Test as select from src {
  key _Text as _Text : redirected to composition child I_SomeTextTP
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("element alias with redirected to parent", () => {
    const cds = `define view Test as select from src {
  key _Assoc as _Alias : redirected to parent I_ParentView
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("annotation with negative float value", () => {
    const cds = `define view Test as select from src {
  @Semantics.valueRange.minimum: -100.000000
  key Amount
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("ltrim/rtrim with escaped backslash string argument", () => {
    const cds = `define view Test as select from src {
  ltrim ( rtrim( Field, '\\\\' ), '\\\\' ) as Alias
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("annotation #() with concatenation expression", () => {
    const cds = `define view Test as select from src {
  @Consumption.semanticObject: #(SOME + 'WEIRD_EXPRESSION')
  key Field
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("association of text cardinality form (one to many)", () => {
    const cds = `define view entity Test as projection on Src
  association of one to many Target as _T on $projection.ID = _T.ID
{ key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("association of text cardinality with EXACT ONE (many to exact one, one to exact one)", () => {
    const cds = `define view entity Test as select from Src
  association of many to exact one I_CurrencyRole as _Role on $projection.CurrencyRole = _Role.CurrencyRole
  association of one to exact one I_Other as _Other on $projection.ID = _Other.ID
{ key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("path filter with join type and WHERE condition", () => {
    const cds = `define view Test as select from src {
  key _Equipment._TimeSeg[left outer where ValidityEnd = '99991231']._Account.SalesOrg
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("case expression with NOT BETWEEN in WHEN condition", () => {
    const cds = `define view Test as select from src {
  case
    when Field = '99991231' then 'E'
    when Flag = 'I' and Field not between $parameters.P_From and $parameters.P_To then 'E'
    else coalesce(Flag, '')
  end as Result
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("arithmetic expressions as CASE WHEN condition operands (A - B > C - D)", () => {
    const cds = `define view Test as select from src {
  case
    when ReorderThreshold - SafetyStock > MaxStock - ReorderThreshold
    then MaxStock - ReorderThreshold
    else ReorderThreshold - SafetyStock
  end as CurrentGreenZone,
  case
    when A - B > C - D or (X = 0 or Y = 0)
    then (2 * A) - B - C
    else cast(0 as mabst)
  end as OtherField
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("association with numeric cardinality beyond 0/1 (e.g. [1..2])", () => {
    const cds = `define view Test as select from src
  association [1..2] to Target as _T on _T.ID = src.ID
{ key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("composition with numeric cardinality [0..3]", () => {
    const cds = `define root view entity Test
  as select from src
  composition [0..3] of ChildView as _Child
  composition [0..*] of OtherView as _Other
{ key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("nested case expression on right side of condition (A <> case when ... then ... else ... end)", () => {
    const cds = `define view Test as select from src {
  cast( case
        when ( CtrlObjForCostCenter <> case when CostCenter = AddrCostCenter
                                            then ltrim( CostCenter, '0' )
                                           else CostCenter
                                       end )
          then 'I'
        else 'V'
        end as mytype preserving type ) as Status
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("searched case with aggregate as searched expression (case min(A) when ... end)", () => {
    const cds = `define view Test as select from src {
  key case min(ValidityStartDate)
        when '99991231' then '99991231'
        else dats_add_days( min(ValidityStartDate), -1, 'UNCHANGED')
      end as ValidityEndDate
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("cast arithmetic expression as condition operand (cast(A)-cast(B) > 0)", () => {
    const cds = `define view Test as select from src {
  case when cast(NetBookValue as abap.dec(23,2)) - cast(AssetNetValue as abap.dec(23,2)) > 0
       then cast(GainOrLoss as abap.dec(23,2))
       else cast(0 as abap.curr(23,2))
       end as AssetGain
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("inline nested join (JOIN src LEFT OUTER JOIN src ON cond1 ON outerCond)", () => {
    const cds = `define view Test as select from Src as ILot
  inner join X as UD
     left outer to one join Y as CanceledILot
       on UD.InspectionLot = CanceledILot.InspectionLot
  on ILot.InspectionLot = UD.InspectionLot
{ key A }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("static where filter in FROM clause (select from Table [Field = 'Value'])", () => {
    const cds = `define view Test
  as select from I_SomeTable [SomeField = 'VAL']
{ key Field1 }`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("scientific notation float literal in CASE WHEN (0.0000000000000000E+00)", () => {
    const cds = `define view Test as select from src {
  cast (
    case MaintCallCntrRdng
        when 0.0000000000000000E+00 then cast ( '' as dzeieh)
        else MaintenanceTaskPerformanceUnit
    end
  as dzeieh) as F
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("abap.dec typed literal in cast (abap.dec'000' as type preserving type)", () => {
    const cds = `define view Test as select from src {
  cast( abap.dec'000' as farp_dzbd3t preserving type ) as RefInvcNetPaymentDays
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("path filter with text cardinality [to one: cond]", () => {
    const cds = `define view Test as select from src {
  _Order._Status[ to one: StatusIsActive = 'X' and StatusCode = 'I0045' ].StatusCode as F
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("path filter with numeric range cardinality [0..1: cond]", () => {
    const cds = `define view Test as select from src {
  _Assoc[ 0..1: Language = $session.system_language ].Name as F
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("path filter with wildcard cardinality and join type [*:inner]", () => {
    const cds = `define view Test as select from src {
  _Network[*:inner].NetworkID,
  _Network[*:inner].NetworkName
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("generic user-defined function call in cast (GET_NUMERIC_VALUE(arg) as type)", () => {
    const cds = `define view Test as select from src {
  cast(GET_NUMERIC_VALUE(_Assoc.Amount) as abap.dec(23,6)) as ConvertedAmount
}`;
    const file = new MemoryFile("test.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  // ---------------------------------------------------------------------------
  // New grammar additions
  // ---------------------------------------------------------------------------

  it("hierarchy: depth with integer literal", () => {
    const cds = `define hierarchy V as parent child hierarchy(
  source T child to parent association _a
  siblings order by id
  depth 5
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: depth with parameter reference (:p)", () => {
    const cds = `define hierarchy V with parameters p_depth : abap.int4
as parent child hierarchy(
  source T child to parent association _a
  siblings order by id ascending
  depth :p_depth
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: load bulk", () => {
    const cds = `define hierarchy V with parameters p_id : abap.raw(16)
as parent child hierarchy(
  source T child to parent association _a
  start where id = :p_id
  siblings order by id
  load bulk
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: load incremental", () => {
    const cds = `define hierarchy V as parent child hierarchy(
  source T child to parent association _a
  siblings order by id
  load incremental
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: date range parameters", () => {
    const cds = `define hierarchy V with parameters
  p_from : dats,
  p_to   : dats
as parent child hierarchy(
  source T child to parent association _a
  siblings order by id
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("define abstract entity with parameters", () => {
    const cds = `define abstract entity V
  with parameters p_id : abap.int4
{
  key id : abap.int4;
  name   : abap.char(40);
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("define external entity", () => {
    const cds = `define external entity V external name DATATYPES
{
  key id : abap.int4;
  name   : abap.char(40);
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("define writable external entity", () => {
    const cds = `define writable external entity V external name FOO
{
  key id : abap.int4;
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("define static entity", () => {
    const cds = `define static entity V
{
  key code : abap.char(2);
  description : abap.char(40);
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("define table entity (inline body)", () => {
    const cds = `define table entity V
{
  key id : abap.int4;
  name   : abap.char(40);
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("define root table entity with select", () => {
    const cds = `define root table entity V
as select from base_table {
  key id,
  name
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("projection view with redefine association redirected to composition child", () => {
    const cds = `define root view entity V
  provider contract transactional_query
  as projection on BaseView
    redefine association _child
      redirected to composition child ChildEntity
{
  key Id,
  _child.Field as field_exposure
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("projection view with redefine association redirected to plain entity", () => {
    const cds = `define root view entity V as projection on Base
  redefine association _assoc
    redirected to OtherEntity
{
  key Id
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("select from association path (T._Assoc)", () => {
    const cds = `define view entity V as select from Base._SomeAssoc {
  key carrid,
  connid
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("select from series_generate_date() — colon-style named args with typed literals", () => {
    const cds = `define view entity V as select from series_generate_date(
    step: 30,
    from_value: abap.datn'20200101',
    to_value: abap.datn'20220102'
  ) {
    key generated_period_start,
    generated_period_end,
    element_number
  }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("select from series_generate_time() — timn typed literal", () => {
    const cds = `define view entity V as select from series_generate_time(
    step: 2,
    from_value: abap.timn'131002',
    to_value: abap.timn'230102'
  ) {
    key generated_period_start
  }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("select from series_generate_timestamp() — utcl typed literal", () => {
    const cds = `define view entity V as select from series_generate_timestamp(
    step: 2,
    from_value: abap.utcl'2020-07-20 12:23:01.1234567',
    to_value: abap.utcl'2020-07-20 12:23:11.1234567'
  ) {
    key generated_period_start
  }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("series_generate with arrow named args and interval 1 day", () => {
    const cds = `define view entity V
  with parameters p_from : abap.dats, p_to : abap.dats
  as select from series_generate_date(
    date_start => :p_from,
    date_end   => :p_to,
    increment  => interval 1 day
  ) as s {
    key s.element as date_val
  }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("avg(function_call(...) as type) — nested function in aggregate", () => {
    const cds = `define view entity V as select from demo_expressions {
  avg( abs(num1) as abap.dec(12,2) ) as average_abs
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("union all with parenthesized branch ( select ... union select ... )", () => {
    const cds = `define view entity V as select from T { key id, val }
union all
(
  select from T { key id, val } where id = 3
  union
  select from T { key id, val } where id = 6
)`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("define writable view entity", () => {
    const cds = `define writable view entity V as select from T {
  key id as Id,
  name as Name
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("external entity with double-quoted external name and with federated data provided at runtime", () => {
    const cds = `define external entity V
  external name "MY_DDIC_TABLE"
{
  key id : abap.char(10) external name "K_ID";
  name   : abap.char(40);
}
with federated data provided at runtime`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("external entity with federated data provided by schema", () => {
    const cds = `define external entity V external name DATATYPES {
  key id : abap.int4;
}
with federated data
provided by MY_SCHEMA`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("writable external entity with double-quoted external name", () => {
    const cds = `define writable external entity V
  external name "WRITABLE_TABLE"
{
  key SYSID : abap.char(3) external name "K_SYSID";
  NAME      : abap.char(40);
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("include ASPECT.field in select list (bind aspect)", () => {
    const cds = `define view entity V as select from T
  bind aspect MY_ASPECT ( id => $projection.IdVE )
{
  key id         as IdVE,
      include MY_ASPECT.d34n,
      include MY_ASPECT.utcl
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("path filter [to exact one] in association path", () => {
    const cds = `define view entity V as select from T
  association [1] to U as _U on T.id = _U.id
{
  key T.id,
  _U[to exact one].name as name
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("path filter [to exact one: inner where cond]", () => {
    const cds = `define view entity V as select from T
  association [*] to U as _U on T.id = _U.id
{
  key T.id,
  _U[to exact one: inner where language = 'D'].name as name
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: multiple parents leaves", () => {
    const cds = `define hierarchy V as parent child hierarchy(
  source T child to parent association _a
  start where id = 'A'
  siblings order by id
  multiple parents leaves
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: generate spantree", () => {
    const cds = `define hierarchy V as parent child hierarchy(
  source T child to parent association _a
  start where id = 'A' or id = 'B'
  siblings order by id
  generate spantree
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: period from ... to ... valid from ... to ...", () => {
    const cds = `define hierarchy V with parameters p_from : dats, p_to : dats
as parent child hierarchy(
  source T child to parent association _a
  period from valid_from to valid_to
    valid from $parameters.p_from to $parameters.p_to
  siblings order by id
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: load $parameters.p_load (parameterized load mode)", () => {
    const cds = `define hierarchy V with parameters p_load : abap.char(11)
as parent child hierarchy(
  source T child to parent association _a
  siblings order by id
  load $parameters.p_load
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("abap.datn / abap.timn / abap.utcl typed string literals", () => {
    const cds = `define view entity V as select from T {
  abap.datn'20200101' as date_start,
  abap.timn'120000'   as time_val,
  abap.utcl'2020-01-01 12:00:00.0000000' as ts_val
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("zero-argument scalar function call FUNC()", () => {
    const cds = `define view entity V as select from T {
  DEMO_CDS_SCALAR_HELLOWORLD() as MyFunc
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: orphans error", () => {
    const cds = `define hierarchy V as parent child hierarchy(
  source T child to parent association _a
  siblings order by id
  orphans error
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: cycles error", () => {
    const cds = `define hierarchy V as parent child hierarchy(
  source T child to parent association _a
  siblings order by id
  cycles error
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: cache on", () => {
    const cds = `define hierarchy V as parent child hierarchy(
  source T child to parent association _a
  siblings order by id
  cache on
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy: multiple parents leaves only", () => {
    const cds = `define hierarchy V as parent child hierarchy(
  source T child to parent association _a
  siblings order by id
  multiple parents leaves only
) { id, parent }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("provider contract SQL_QUERY", () => {
    const cds = `define root view entity V
  provider contract sql_query
  as projection on T { key id }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("extend abstract entity with fields", () => {
    const cds = `extend abstract entity MyAbstractEntity with {
  newField : abap.char(40);
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("extend custom entity with fields", () => {
    const cds = `extend custom entity MyCustomEntity with {
  key newKey : abap.int4;
  extraField : abap.char(20);
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("typed virtual element declaration VIRTUAL name : Type", () => {
    const cds = `define view entity V as select from T {
  key id,
  virtual computedField : abap.char(40)
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("view with WITH HIERARCHY clause", () => {
    const cds = `define view entity V as select from T {
  key id,
  parent_id
}
with hierarchy MY_HIERARCHY`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("annotation with single-quoted string value", () => {
    const cds = `@EndUserText.label: 'My Label'
define view V as select from T { key id }`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy with single-quoted annotation label", () => {
    const cds = `@EndUserText.label: '.'
define hierarchy H as parent child hierarchy (
  source T
  child to parent association p
  start where sum(x) = 42
  depth 5
  nodetype z
  generate spantree
  cache off
)
{ key z }`;
    const file = new MemoryFile("h.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("path filter with MANY TO EXACT ONE cardinality", () => {
    const cds = `define view V as select from T {
  assoc[many to exact one: x = 1].field
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("path filter with MANY TO ONE cardinality", () => {
    const cds = `define view V as select from T {
  assoc[many to one: x = 'A'].field
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("include element with wildcard", () => {
    const cds = `define view entity V as select from T {
  include ASPECT.*
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("include element with wildcard and excluding clause", () => {
    const cds = `define view entity V as select from T {
  include ASPECT.* excluding { field1, field2 }
}`;
    const file = new MemoryFile("v.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("abstract entity with association to parent (no ON clause)", () => {
    const cds = `define abstract entity E {
  key id : abap.char(20);
  _parent : association to parent ROOT_ENTITY;
}`;
    const file = new MemoryFile("e.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("extend view with association definition before element body", () => {
    const cds = `extend view BASE with EXT
association to TARGET as _t on _t.id = BASE.id
{ field1 }`;
    const file = new MemoryFile("e.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("extend view without extension name and with association", () => {
    const cds = `extend view BASE with
association to TARGET as _t on _t.id = BASE.id
{ field1 }`;
    const file = new MemoryFile("e.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("extend view with literal element in body", () => {
    const cds = `extend view BASE with EXT {
  'constant' as alias
}`;
    const file = new MemoryFile("e.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy with depth before nodetype", () => {
    const cds = `define hierarchy H with parameters p1 : abap.int1
  as parent child hierarchy (
    source T
    child to parent association p
    start where sum(x) = 42
    siblings order by name_field
    depth $parameters.p1
    nodetype type_field
    generate spantree
    cache off
  )
{
  key type_field
}`;
    const file = new MemoryFile("h.ddls.asddls", cds);
    expect(new CDSParser().parse(file)).to.be.instanceof(ExpressionNode);
  });

  it("abap.sstr typed literal in WHERE condition", () => {
    const cds = `define view V as select from T { key id } where name = abap.sstr'ABC'`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("abap.sstr typed literal in element list", () => {
    const cds = `define view V as select from T { abap.sstr'ABCD' as label }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("association parameter with DEFAULT keyword", () => {
    const cds = `define view entity V as select from T
  association to B( p1: 'E' default ) as _b on 1 = 1
{ key id }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("parameterized call with arrow-style args in element path", () => {
    const cds = `define view entity V as select from T { func( x => 'A' ).field as f }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("association to parameterized target", () => {
    const cds = `define view entity V as select from T
  association to B( p1: 'E' ) as _b on 1 = 1
{ key id }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("3-level association path as FROM source", () => {
    const cds = `define view V as select from T.assoc1.assoc2 { key id }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("3-level path with filter as JOIN source", () => {
    const cds = `define view entity V as select from T
  join T.a.b[x = T.z] as c on 1 = 1
{ key id }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("multiple bind aspect clauses", () => {
    const cds = `define view entity V as select from T
  bind aspect A( x => T.y )
  bind aspect B( z => T.w )
{ key id }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("bind aspect with alias", () => {
    const cds = `define view entity V as select from T
  bind aspect A( x => T.y ) as asp1
{ key id }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("bind aspect with typed literal in binding arg", () => {
    const cds = `define view entity V as select from T
  bind aspect A( x => abap.char'test' )
{ key id }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("include element with signature only", () => {
    const cds = `define view entity V as select from T { include ASPECT.field signature only }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("function call with dotted path continuation", () => {
    const cds = `define view entity V as select from T { my_func( p: 'A' ).field as f }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy depth with typed literal", () => {
    const cds = `define hierarchy H as parent child hierarchy (
  source T
  child to parent association p
  depth abap.int4'5'
)
{ key id }`;
    expect(new CDSParser().parse(new MemoryFile("h.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("view with parenthesized SELECT body", () => {
    const cds = `define view entity V as ( select from T { key id } )`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("view with union of parenthesized SELECT branches", () => {
    const cds = `define view entity V as
  ( select from A { key id } union select from B { key id } )
  union
  ( select from C { key id } )`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("view with parenthesized EXCEPT branches", () => {
    const cds = `define view entity V as
  ( select from A { key id } )
  except
  ( select from B { key id } )`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("view with parenthesized INTERSECT branches", () => {
    const cds = `define view entity V as
  ( select from A { key id } )
  intersect
  ( select from B { key id } )`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("element alias with slash-namespaced name", () => {
    const cds = `define view entity V as select from T { x as _/mynamespace/alias }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("define table entity — field annotations sit under CDSTableField", () => {
    const cds = `@EndUserText.label: 'head'
define table entity T {
  key id : abap.int4 not null;
  @EndUserText.label: 'field1 label'
  @Semantics.text: true
  field1 : abap.char(30);
  @EndUserText.label: 'field2 label'
  field2 : abap.char(5);
}`;
    const file = new MemoryFile("t.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
    // Find all CDSTableField nodes — each should carry its own annotations.
    const tableFields = findAll(parsed!, "CDSTableField");
    expect(tableFields.length).to.equal(3);
    // The first field (key id) has 0 annotations, the second/third each have annotations.
    const withAnnos = tableFields.filter(tf => findAll(tf, "CDSAnnotation").length > 0);
    expect(withAnnos.length).to.equal(2);
    // Head annotation stays direct child of the root, not wrapped in CDSTableField.
    const rootAnnos = parsed!.getChildren().filter(c => c.get().constructor.name === "CDSAnnotation");
    expect(rootAnnos.length).to.equal(1);
  });



  it("debug: table entity plain field", () => {
    const cds = `define table entity E { key id : abap.int4; }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("debug: table entity assoc no body field", () => {
    const cds = `define table entity E { _rel : association to O on _rel.id = x; }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("debug: table entity key plus assoc", () => {
    const cds = `define table entity E { key id : abap.int4; _rel : association to O on _rel.id = x; }`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("debug: table entity assoc simple", () => {
    const cds = `define table entity E {
  key id : abap.int4;
  _rel : association to O on _rel.id = id;
}`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("debug: table entity assoc T.id", () => {
    const cds = `define table entity T {
  key id : abap.int4;
  _rel : association to O on _rel.id = T.id;
}`;
    expect(new CDSParser().parse(new MemoryFile("v.ddls.asddls", cds))).to.be.instanceof(ExpressionNode);
  });

  it("define table entity with association/composition wrapped in CDSTableField", () => {
    const cds = `define table entity T {
  key id : abap.int4 not null;
  @Semantics.text: true
  _rel : association to O on _rel.id = T.id;
}`;
    const file = new MemoryFile("t.ddls.asddls", cds);
    const parsed = new CDSParser().parse(file);
    expect(parsed).to.be.instanceof(ExpressionNode);
    const tableFields = findAll(parsed!, "CDSTableField");
    expect(tableFields.length).to.equal(2);
    // The assoc should carry the annotation.
    const withAnnos = tableFields.filter(tf => findAll(tf, "CDSAnnotation").length > 0);
    expect(withAnnos.length).to.equal(1);
  });

});

// Recursively find all nodes of a given class name under `n`.
function findAll(n: any, className: string): any[] {
  const out: any[] = [];
  function walk(x: any): void {
    const k = x.get?.()?.constructor?.name;
    if (k === className) { out.push(x); }
    for (const c of x.getChildren?.() ?? []) { walk(c); }
  }
  walk(n);
  return out;
}

// ---------------------------------------------------------------------------
// Quoted identifier support in CDSName
// ---------------------------------------------------------------------------
describe("CDS Parser — quoted identifiers", () => {

  function parse(source: string) {
    const file = new MemoryFile("v.ddls.acds", source);
    return new CDSParser().parse(file);
  }

  it("FROM-clause alias with standard name quoted: parses successfully", () => {
    const parsed = parse(`define view v as select from t as "MyAlias" { key t.id }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("FROM-clause alias with = prefix: parses successfully", () => {
    const parsed = parse(`define view v as select from t as "=A0" { key t.id }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("JOIN alias with = prefix: parses successfully", () => {
    const parsed = parse(`define view v as select from t inner join u as "=A1" on t.id = u.id { key t.id }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("column alias with = prefix: parses successfully", () => {
    const parsed = parse(`define view v as select from t { key t.id as "=MYKEY" }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("FROM-clause alias '\"=A0\"' token value preserved in CDSAs → CDSName", () => {
    const parsed = parse(`define view v as select from t as "=A0" { key t.id }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
    // Find CDSSource's CDSAs child and read the alias token
    const sources = findAll(parsed, "CDSSource");
    expect(sources.length).to.equal(1);
    const asNodes = findAll(sources[0], "CDSAs");
    expect(asNodes.length).to.equal(1);
    const nameNodes = findAll(asNodes[0], "CDSName");
    expect(nameNodes.length).to.be.greaterThan(0);
    const tok = nameNodes[0].getFirstToken().getStr();
    expect(tok).to.equal('"=A0"');
  });

  it("quoted identifier with special chars (hyphen) parses", () => {
    const parsed = parse(`define view v as select from t as "my-alias" { key t.id }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("view name itself can be quoted", () => {
    const parsed = parse(`define view "MyView" as select from t { key t.id }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

});

// ---------------------------------------------------------------------------
// Post-annotations on select-list elements
// (`col as name @<Annotation.path: value` — annotation AFTER the element)
// ---------------------------------------------------------------------------
describe("CDS Parser — post-annotations on elements", () => {

  function parseView(source: string) {
    const file = new MemoryFile("v.ddls.acds", source);
    return new CDSParser().parse(file);
  }

  it("single post-annotation after `as` alias parses", () => {
    const parsed = parseView(
      `define view V as select from t { key t.id as x @<ObjectModel.text.association: '_A' }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("post-annotation on non-last column, followed by comma and next column, parses", () => {
    const parsed = parseView(
      `define view V as select from t { key t.id as x @<Anno: '_A', y as y }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("multiple post-annotations on the same element parse", () => {
    const parsed = parseView(
      `define view V as select from t { key t.id as x @<A.x: '1' @<B.y: '2' }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("post-annotation combined with pre-annotation parses", () => {
    const parsed = parseView(
      `define view V as select from t { @Semantics.text: true key t.id as x @<A: '_A' }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("post-annotation on aggregated column with alias parses", () => {
    const parsed = parseView(
      `define view V as select from t { sum(t.qty) as total @<Semantics.amount.currencyCode: 'CURR' }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  // `define` is optional
  it("projection without define keyword", () => {
    const parsed = parseView(
      `root view entity v as projection on foo as myfoo {
         key mykey,
         _myassoc[ carrid = 'LH' and connid = '4000' ] as _a : redirected to BAR
       }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("abstract entity without define keyword", () => {
    const parsed = parseView(`abstract entity e { key id : abap.int4; }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("custom entity without define keyword", () => {
    const parsed = parseView(`custom entity e { key id : abap.int4; }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("table entity without define keyword", () => {
    const parsed = parseView(`table entity t { key id : abap.int4; }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("external entity without define keyword", () => {
    const parsed = parseView(`external entity e { key id : abap.int4; }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("hierarchy without define keyword", () => {
    const parsed = parseView(`hierarchy h as parent child hierarchy (
  source I_OrgUnit
  child to parent association _Parent
) { key NodeID }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  // Long boolean WHERE chain (and/not/between/like/paren). The AND/OR chain
  // repeats a single condition term (not the whole CDSCondition), so this
  // stays linear rather than exponential.
  it("where long boolean chain", () => {
    const parsed = parseView(`define view v as select from t {
  carrid
} where         carrid = 'AA'
  and not       carrid = 'BB'
  and not ( not carrid = 'CC' )
  and     seatsocc     between 10 and 20
  and     seatsocc not between 30 and 40
  and     planetype     like 'A%' escape '$'
  and not planetype not like 'D%' escape '*'
  and     connid is     initial`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("extend view entity with composition numeric cardinality", () => {
    const parsed = parseView(`extend view entity ztab1 with composition [0..*] of ztab2 as _assoc1 { ztab1.field1 as f1, _assoc1 }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("extend view entity with composition no cardinality", () => {
    const parsed = parseView(`extend view entity ztab1 with composition of ztab2 as _assoc1 { _assoc1 }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });

  it("extend view entity with composition text cardinality", () => {
    const parsed = parseView(`extend view entity ztab1 with composition of exact one to many ztab2 as _assoc1 { _assoc1 }`);
    expect(parsed).to.be.instanceof(ExpressionNode);
  });
});

describe("CDS Parser — data sources", () => {
  // [source, parsed as an entity path, parameters directly after the first name]
  const cases: [string, boolean, boolean][] = [
    ["zsource", true, false],
    ["zsource( p_key : 'A' )", true, true],
    ["zi_source( p_key : 'A' )", true, true],
    ["zi_source( p_key => 'A' )", true, true],
    ["/abc/i_foo( p_key : $session.user )", true, true],
    ["series_generate_date( step: 30, from_value: abap.datn'20200101', to_value: abap.datn'20220102' )", true, true],
    ["zi_source( p_key : 'A' )[ field = 'B' ]", true, true],
    ["zsource( p_key : 'A' )[1: field = 'B']", true, true],
    ["zi_source( p_key : 'A' )[1: field = 'B']", true, true],
    ["zsource( p_key : 'A' )._assoc", true, true],
    ["zi_source( p_key : 'A' )._assoc", true, true],
    ["zsource._assoc", true, false],
    ["zsource._assoc( p_key : 'A' )", true, false],
    ["zi_source( p_key => interval 1 day )", false, false],
    ["series_generate_date( date_start => :p_from, increment => interval 1 day )", false, false],
  ];
  for (const [source, isEntity, hasParameters] of cases) {
    it(source, () => {
      const cds = `define view entity zi_bar as select from ${source} as s { key s.field }`;
      const parsed = new CDSParser().parse(new MemoryFile("zi_bar.ddls.asddls", cds));
      expect(parsed).to.be.instanceof(ExpressionNode);
      const first = parsed!.findFirstExpression(CDSSource)!.getFirstChild()!;
      expect(first.get()).to.be.instanceof(isEntity ? CDSPrefixedName : CDSFunction);
      expect(first.getChildren()[1]?.get() instanceof CDSParametersSelect).to.equal(hasParameters);
    });
  }
});

describe("CDS Parser — DEFINE TYPE", () => {
  const parse = (cds: string) => new CDSParser().parseType(new MemoryFile("ztype.drty.acds", cds));

  const valid = [
    `define type zsimple : abap.int4`,
    `define type zsimple: abap.dec( 10, 2 );`,
    `define type zsimple : zdata_element`,
    `@EndUserText.label: 'Integer'
@EndUserText.quickinfo: 'Integer Value'
// comment
define type /DMO/FSA_BT_ProgressInteger: /DMO/FSA_BT_Integer`,
    `@EndUserText.label: 'Days of the week'
define type DEMO_CDS_ENUM_WEEKDAY : abap.int1 enum
{
  @EndUserText.label: 'Monday'
  MON = initial;
  @EndUserText.label: 'Tuesday'
  TUE =       1;
}`,
    `define type zenum : abap.char( 2 ) enum { NONE = initial; SOME = 'S1'; }`,
    `define type zstack : zenum;`,
  ];
  for (const cds of valid) {
    it("parses: " + cds.replace(/\s+/g, " "), () => {
      expect(parse(cds)?.get()).to.be.instanceof(CDSDefineType);
    });
  }

  const invalid = [
    `define type zsimple`,
    `define type zsimple : abap.int4 enum { }`,
    `define type zenum : abap.int1 enum { MON = initial }`,
  ];
  for (const cds of invalid) {
    it("rejects: " + cds, () => {
      expect(parse(cds)).to.equal(undefined);
    });
  }

  it("only in a CDS type", () => {
    expect(new CDSParser().parse(new MemoryFile("zview.ddls.asddls", "define type zview : abap.int4"))).to.equal(undefined);
    expect(parse("define view entity ztype as select from t000 { key mandt }")).to.equal(undefined);
  });
});
