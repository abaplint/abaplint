import {expect} from "chai";
import {Config, IFile, MemoryFile, Registry, Version} from "../../src";
import {CompleteStructureConversion, CompleteStructureConversionConf} from "../../src/rules";

const source = (body: string) => `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF t_order,
             id    TYPE i,
             price TYPE i,
           END OF t_order.
    TYPES: BEGIN OF t_line,
             price    TYPE i,
             id       TYPE i,
             position TYPE i,
           END OF t_line.
    TYPES: BEGIN OF t_same,
             id    TYPE i,
             price TYPE i,
           END OF t_same.
    TYPES: BEGIN OF t_range,
             low  TYPE i,
             high TYPE i,
           END OF t_range.
    TYPES: BEGIN OF t_text,
             id    TYPE i,
             price TYPE string,
           END OF t_text.
    TYPES t_orders TYPE STANDARD TABLE OF t_order WITH EMPTY KEY.
    TYPES t_lines TYPE STANDARD TABLE OF t_line WITH EMPTY KEY.
    TYPES t_sames TYPE STANDARD TABLE OF t_same WITH EMPTY KEY.
    TYPES t_ranges TYPE STANDARD TABLE OF t_range WITH EMPTY KEY.
    TYPES: BEGIN OF t_deep_order,
             sub TYPE t_order,
             tab TYPE t_orders,
           END OF t_deep_order.
    TYPES: BEGIN OF t_deep_line,
             tab TYPE t_lines,
             sub TYPE t_line,
           END OF t_deep_line.
    TYPES: BEGIN OF t_deep_same,
             sub TYPE t_same,
             tab TYPE t_sames,
           END OF t_deep_same.
    TYPES: BEGIN OF t_chars,
             a TYPE c LENGTH 2,
             b TYPE c LENGTH 2,
           END OF t_chars.
    METHODS constructor IMPORTING range TYPE t_range OPTIONAL.
    METHODS get RETURNING VALUE(order) TYPE t_order.
    METHODS set IMPORTING range TYPE t_range OPTIONAL any TYPE any OPTIONAL EXPORTING out TYPE t_range CHANGING both TYPE t_range.
    METHODS single IMPORTING range TYPE t_range.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD get.
  ENDMETHOD.
  METHOD set.
  ENDMETHOD.
  METHOD single.
  ENDMETHOD.
  METHOD run.
    DATA order TYPE t_order.
    DATA order2 TYPE t_order.
    DATA line TYPE t_line.
    DATA same TYPE t_same.
    DATA range TYPE t_range.
    DATA text TYPE t_text.
    DATA orders TYPE t_orders.
    DATA lines TYPE t_lines.
    DATA sames TYPE t_sames.
    DATA ranges TYPE t_ranges.
    DATA deep_order TYPE t_deep_order.
    DATA deep_line TYPE t_deep_line.
    DATA deep_same TYPE t_deep_same.
    DATA chars TYPE t_chars.
    DATA c4 TYPE c LENGTH 4.
    DATA obj TYPE REF TO lcl.
    DATA void TYPE zvoid_structure.
    FIELD-SYMBOLS <any> TYPE any.
    ${body}
  ENDMETHOD.
ENDCLASS.`;

function messages(files: IFile[], conf: Partial<CompleteStructureConversionConf>): string[] {
  const config = Config.getDefault(Version.v758).get();
  config.syntax.errorNamespace = "^(Z|Y)(?!VOID)";
  const reg = new Registry(new Config(JSON.stringify(config))).addFiles(files).parse();
  const rule = new CompleteStructureConversion();
  rule.setConfig(Object.assign(new CompleteStructureConversionConf(), conf));
  rule.initialize(reg);
  const issues = [...reg.getObjects()].flatMap(o => [...rule.run(o)]);
  return issues.map(i => i.getMessage());
}

function run(body: string, conf: Partial<CompleteStructureConversionConf>): string[] {
  return messages([new MemoryFile("zfoo.prog.abap", source(body))], conf);
}

type Test = {abap: string, issues: string[]};

function check(title: string, conf: Partial<CompleteStructureConversionConf>, tests: Test[]) {
  describe(`complete_structure_conversion, ${title}`, () => {
    // a statement that is not understood would give no issues
    it("the code has no syntax errors", () => {
      for (const test of tests) {
        const marker = run(test.abap + " range = order.", {byPosition: true});
        expect(marker.some(m => m.includes(`"lcl=>t_order" is assigned to structure "lcl=>t_range"`)), test.abap).to.equal(true);
      }
    }).timeout(10000);
    for (const test of tests) {
      it(test.abap, () => {
        const found = run(test.abap, conf);
        expect(found.length, found.join("\n")).to.equal(test.issues.length);
        test.issues.forEach((issue, i) => expect(found[i]).to.contain(issue));
      });
    }
  });
}

const assigned = "by position, use CORRESPONDING or VALUE";

check("only by position by default", {}, [
  {abap: "line = order.", issues: [assigned]},
  {abap: "order = same.", issues: []},
  {abap: "line = CORRESPONDING #( order ).", issues: []},
  {abap: "line = VALUE #( id = 1 ).", issues: []},
]);

check("by position", {byPosition: true}, [
  {abap: "line = order.", issues: [`structure "lcl=>t_order" is assigned to structure "lcl=>t_line" ${assigned}`]},
  {abap: "range = order.", issues: [assigned]},
  {abap: "MOVE order TO line.", issues: [assigned]},
  {abap: "range = order2 = order.", issues: [assigned]},
  {abap: "lines = orders.", issues: [assigned]},
  {abap: "ranges = orders.", issues: [assigned]},
  {abap: "range = get( ).", issues: [assigned]},
  {abap: "range = orders[ 1 ].", issues: [assigned]},
  {abap: "range = deep_order-sub.", issues: [assigned]},
  {abap: "range = VALUE t_order( id = 1 ).", issues: [assigned]},
  {abap: "c4 = chars.", issues: [`structure "lcl=>t_chars" is assigned to "`]},
  {abap: "chars = c4.", issues: [assigned]},
  {abap: "chars = 'abcd'.", issues: [assigned]},
  {abap: "order = order2.", issues: []},
  {abap: "order = same.", issues: []},
  {abap: "orders = sames.", issues: []},
  {abap: "deep_order = deep_same.", issues: []},
  {abap: "line = CORRESPONDING #( order ).", issues: []},
  {abap: "DATA(copy) = order.", issues: []},
  {abap: "order-id = line-id.", issues: []},
  {abap: "void = order.", issues: []},
  {abap: "order = void.", issues: []},
  {abap: "ASSIGN order TO <any>. <any> = line. order = <any>.", issues: []},
  {abap: "line = VALUE #( BASE order position = 1 ).", issues: [assigned]},
  {abap: "line = VALUE #( BASE CORRESPONDING #( order ) position = 1 ).", issues: []},
  {abap: "line = CORRESPONDING #( BASE ( order ) range ).", issues: [assigned]},
  {abap: "deep_order = VALUE #( sub = range ).", issues: [assigned]},
  {abap: "deep_order = VALUE #( sub = order sub-id = 2 ).", issues: []},
  {abap: "ranges = VALUE #( ( order ) ( range ) ( LINES OF orders ) ).", issues: [assigned, assigned]},
  {abap: "IF line = order. ENDIF.", issues: [`is compared with structure "lcl=>t_order" by position, compare the components`]},
  {abap: "IF NOT range <> order AND order = same. ENDIF.", issues: ["compared"]},
  {abap: "IF chars = 'abcd'. ENDIF.", issues: ["compared"]},
  {abap: "IF order IS INITIAL OR order = order2. ENDIF.", issues: []},
  {abap: "single( order ).", issues: [`is passed for structure "lcl=>t_range" by position`]},
  {abap: "single( range ).", issues: []},
  {abap: "set( EXPORTING range = order any = order IMPORTING out = order CHANGING both = order ).", issues: ["passed", "passed", "passed"]},
  {abap: "CALL METHOD set EXPORTING range = order CHANGING both = range.", issues: ["passed"]},
  {abap: "obj = NEW #( order ).", issues: ["passed"]},
  {abap: "CREATE OBJECT obj EXPORTING range = order.", issues: ["passed"]},
]);

check("different types", {byPosition: true, differentTypes: true}, [
  {abap: "order = same.", issues: [`structure "lcl=>t_same" is assigned to structure "lcl=>t_order" ${assigned}`]},
  {abap: "orders = sames.", issues: [assigned]},
  {abap: "order = order2.", issues: []},
  {abap: "order = orders[ 1 ].", issues: []},
  {abap: "IF order = same. ENDIF.", issues: []},
]);

check("by name", {byPosition: false, byName: true}, [
  {abap: "line = CORRESPONDING #( order ).", issues: [`No value by its name for "position"`]},
  {abap: "line = CORRESPONDING t_line( order ).", issues: [`"position"`]},
  {abap: "lines = CORRESPONDING #( orders ).", issues: [`"position"`]},
  {abap: "range = CORRESPONDING #( order ).", issues: [`"low", "high"`]},
  {abap: "order = CORRESPONDING #( line ).", issues: []},
  {abap: "orders = CORRESPONDING #( lines ).", issues: []},
  {abap: "order = CORRESPONDING #( void ).", issues: []},
  {abap: "text = CORRESPONDING #( order ).", issues: [`"price"`]},
  {abap: "text = VALUE #( BASE CORRESPONDING #( order ) price = |{ order-price }| ).", issues: []},
  // BASE
  {abap: "line = VALUE #( BASE CORRESPONDING #( order ) position = 1 ).", issues: []},
  {abap: "line = VALUE #( BASE CORRESPONDING #( order ) id = 1 ).", issues: [`"position"`]},
  {abap: "line = VALUE #( BASE VALUE #( BASE CORRESPONDING #( order ) id = 1 ) position = 1 ).", issues: []},
  {abap: "line = CORRESPONDING #( BASE ( line ) order ).", issues: []},
  {abap: "line = CORRESPONDING #( BASE ( VALUE #( ) ) order ).", issues: []},
  {abap: "line = CORRESPONDING #( BASE ( CORRESPONDING #( order ) ) range MAPPING position = low ).", issues: []},
  {abap: "line = CORRESPONDING #( BASE ( CORRESPONDING #( order ) ) order ).", issues: [`"position"`]},
  {abap: "lines = CORRESPONDING #( BASE ( lines ) orders ).", issues: [`"position"`]},
  {abap: "lines = VALUE #( BASE CORRESPONDING #( orders ) ( id = 1 position = 1 ) ).", issues: [`"position"`]},
  // MAPPING and EXCEPT
  {abap: "line = CORRESPONDING #( order MAPPING position = id ).", issues: []},
  {abap: "line = CORRESPONDING #( order MAPPING position = DEFAULT 1 ).", issues: []},
  {abap: "text = CORRESPONDING #( order MAPPING price = price ).", issues: []},
  {abap: "order = CORRESPONDING #( line EXCEPT price ).", issues: [`"price"`]},
  {abap: "order = CORRESPONDING #( line MAPPING id = position EXCEPT * ).", issues: [`"price"`]},
  // substructures and tables in components
  {abap: "deep_order = CORRESPONDING #( DEEP deep_line ).", issues: []},
  {abap: "deep_order = CORRESPONDING #( deep_line ).", issues: [`"tab"`]},
  {abap: "deep_line = CORRESPONDING #( DEEP deep_order ).", issues: [`"tab", "sub-position"`]},
  {abap: "deep_line = CORRESPONDING #( deep_order MAPPING ( sub = sub MAPPING position = id ) ( tab = tab MAPPING position = id ) ).", issues: []},
  {abap: "deep_line = VALUE #( BASE CORRESPONDING #( deep_order ) sub-position = 1 tab = lines ).", issues: []},
  {abap: "deep_same = CORRESPONDING #( deep_order ).", issues: []},
  // a lookup table is not checked
  {abap: `DATA lookup TYPE SORTED TABLE OF t_order WITH UNIQUE KEY id.
    lines = CORRESPONDING #( lines FROM lookup USING id = id ).`, issues: []},
  // RAP
  {abap: "line = CORRESPONDING #( order MAPPING FROM ENTITY ).", issues: [`"position"`]},
  // MOVE-CORRESPONDING
  {abap: "MOVE-CORRESPONDING order TO line.", issues: [`"position"`]},
  {abap: "MOVE-CORRESPONDING line TO order.", issues: []},
  {abap: "MOVE-CORRESPONDING orders TO lines.", issues: [`"position"`]},
  {abap: "MOVE-CORRESPONDING deep_line TO deep_order.", issues: [`"tab"`]},
  {abap: "MOVE-CORRESPONDING deep_line TO deep_order EXPANDING NESTED TABLES.", issues: []},
  // other options
  {abap: "line = order.", issues: []},
  {abap: "line = VALUE #( id = 1 ).", issues: []},
]);

check("entity mapping", {byPosition: false, byName: true, allowEntityMapping: true}, [
  {abap: "line = CORRESPONDING #( order MAPPING FROM ENTITY ).", issues: []},
  {abap: "line = CORRESPONDING #( order ).", issues: [`"position"`]},
]);

check("complete VALUE", {byPosition: false, completeValues: true}, [
  {abap: "line = VALUE #( id = 1 ).", issues: [`"price", "position"`]},
  {abap: "line = VALUE #( id = 1 price = 2 position = 3 ).", issues: []},
  {abap: "line = VALUE #( ).", issues: []},
  {abap: "line = VALUE #( BASE VALUE #( ) id = 1 ).", issues: []},
  {abap: "line = VALUE #( BASE line id = 1 ).", issues: []},
  {abap: "line = VALUE #( BASE VALUE #( id = 1 ) price = 1 ).", issues: [`"position"`]},
  {abap: "deep_order = VALUE #( sub-id = 1 tab = orders ).", issues: [`"sub-price"`]},
  {abap: "deep_order = VALUE #( sub = order tab = orders ).", issues: []},
  {abap: "lines = VALUE #( ( id = 1 price = 2 ) ( ) ( line ) ).", issues: [`"position"`]},
  {abap: "lines = VALUE #( position = 1 ( id = 1 price = 2 ) ( id = 2 ) ).", issues: [`"price"`]},
  {abap: "lines = VALUE #( FOR o IN orders ( id = o-id ) ).", issues: [`"price", "position"`]},
  {abap: "line = CORRESPONDING #( order ).", issues: []},
]);

describe("complete_structure_conversion, database", () => {
  const field = (name: string, type: string) =>
    `<DD03P><FIELDNAME>${name}</FIELDNAME>${name === "ID" ? "<KEYFLAG>X</KEYFLAG>" : ""}<DATATYPE>${type}</DATATYPE><LENG>000010</LENG>${
      type === "INT4" ? "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN>" : ""}</DD03P>`;
  const table = new MemoryFile("ztab.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
   <DD02V><TABNAME>ZTAB</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>TRANSP</TABCLASS></DD02V>
   <DD03P_TABLE>${field("ID", "INT4")}${field("PRICE", "INT4")}${field("NAME", "CHAR")}</DD03P_TABLE>
 </asx:values></asx:abap>
</abapGit>`);
  const tests: Test[] = [
    {abap: "SELECT SINGLE id price FROM ztab INTO CORRESPONDING FIELDS OF order.", issues: []},
    {abap: "SELECT SINGLE * FROM ztab INTO CORRESPONDING FIELDS OF @order.", issues: []},
    {abap: "SELECT * FROM ztab INTO CORRESPONDING FIELDS OF TABLE @lines.", issues: [`"position"`]},
    {abap: "SELECT id FROM ztab INTO CORRESPONDING FIELDS OF TABLE @orders.", issues: [`"price"`]},
    {abap: "SELECT id, price, id AS position FROM ztab INTO CORRESPONDING FIELDS OF TABLE @lines.", issues: []},
    {abap: "SELECT id, price, 1 AS position FROM ztab INTO CORRESPONDING FIELDS OF TABLE @lines.", issues: []},
    {abap: "SELECT FROM ztab AS t FIELDS t~id, t~price INTO CORRESPONDING FIELDS OF TABLE @text_rows.", issues: [`"price"`]},
    {abap: "SELECT id, price FROM zvoid INTO CORRESPONDING FIELDS OF TABLE @lines.", issues: [`"position"`]},
    {abap: "SELECT * FROM zvoid INTO CORRESPONDING FIELDS OF TABLE @lines.", issues: []},
    {abap: "SELECT (fields) FROM ztab INTO CORRESPONDING FIELDS OF TABLE @lines.", issues: []},
    {abap: "SELECT id, price FROM ztab INTO TABLE @orders.", issues: []},
  ];
  for (const test of tests) {
    it(test.abap, () => {
      const abap = source(`DATA text_rows TYPE STANDARD TABLE OF t_text WITH EMPTY KEY. DATA fields TYPE string.
        ${test.abap} line = CORRESPONDING #( range ).`);
      const found = messages([new MemoryFile("zfoo.prog.abap", abap), table], {byName: true});
      // the last one shows that the code has no syntax errors
      expect(found.length, found.join("\n")).to.equal(test.issues.length + 1);
      test.issues.forEach((issue, i) => expect(found[i]).to.contain(issue));
    });
  }
});

describe("complete_structure_conversion, function modules", () => {
  const file = (name: string, content: string) => new MemoryFile(name, `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0"><asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
${content}</asx:values></asx:abap></abapGit>`);
  const field = (name: string) => `<DD03P><FIELDNAME>${name}</FIELDNAME><INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN>`
    + `<DATATYPE>INT4</DATATYPE><LENG>000010</LENG></DD03P>`;
  const files = [
    file("zrange.tabl.xml", `<DD02V><TABNAME>ZRANGE</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>INTTAB</TABCLASS></DD02V>
      <DD03P_TABLE>${field("LOW")}${field("HIGH")}</DD03P_TABLE>`),
    file("zfugr.fugr.xml", `<AREAT>test</AREAT><FUNCTIONS><item><FUNCNAME>Z_SET</FUNCNAME>
      <IMPORT><RSIMP><PARAMETER>I_RANGE</PARAMETER><TYP>ZRANGE</TYP><OPTIONAL>X</OPTIONAL></RSIMP></IMPORT>
      <CHANGING><RSCHA><PARAMETER>C_RANGE</PARAMETER><TYP>ZRANGE</TYP><OPTIONAL>X</OPTIONAL></RSCHA></CHANGING>
      <EXPORT><RSEXP><PARAMETER>E_RANGE</PARAMETER><TYP>ZRANGE</TYP></RSEXP></EXPORT></item></FUNCTIONS>`),
  ];
  const tests: Test[] = [
    {abap: "EXPORTING i_range = order IMPORTING e_range = order CHANGING c_range = order", issues: ["passed", "passed", "passed"]},
    {abap: "EXPORTING i_range = range IMPORTING e_range = range CHANGING c_range = range", issues: []},
  ];
  for (const test of tests) {
    it(test.abap, () => {
      const abap = source(`CALL FUNCTION 'Z_SET' ${test.abap}. line = order.`);
      const found = messages([new MemoryFile("zfoo.prog.abap", abap), ...files], {byPosition: true});
      expect(found.length, found.join("\n")).to.equal(test.issues.length + 1);
      test.issues.forEach((issue, i) => expect(found[i]).to.contain(issue));
    });
  }
});
