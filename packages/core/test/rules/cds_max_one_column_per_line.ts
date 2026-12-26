import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {expect} from "chai";
import {DataDefinition} from "../../src/objects";
import {CDSMaxOneColumnPerLine} from "../../src/rules";

async function findPositions(cds: string): Promise<string[]> {
  const reg = new Registry().addFile(new MemoryFile("foobar.ddls.asddls", cds));
  await reg.parseAsync();
  const object = reg.getFirstObject()! as DataDefinition;
  expect(object.getTree()).to.not.equal(undefined);
  const issues = new CDSMaxOneColumnPerLine().initialize(reg).run(object);
  return issues.map(i => i.getStart().getRow() + ":" + i.getStart().getCol());
}

const tests: {name: string, cds: string, expected: string[]}[] = [
  {
    name: "view entity, one column per line",
    cds: `define view entity test as select from source
  association [1..1] to target as _Assoc on _Assoc.id = source.id
{
  key id,
  @EndUserText.label: 'Name'
  name as Name,
  case status
    when 'A' then 1
    else 2
  end as Status,
  _Assoc
}`,
    expected: [],
  },
  {
    name: "single column on the line of the braces",
    cds: `define view entity test as select from source { key id }`,
    expected: [],
  },
  {
    name: "commas at the start of the line",
    cds: `define view entity test as select from source {
  key id
  , field1
  , field2
}`,
    expected: [],
  },
  {
    name: "all columns",
    cds: `define view entity test as select from source { * }`,
    expected: [],
  },
  {
    name: "view entity, three columns on one line",
    cds: `define view entity test as select from source {
  key id, field1, field2
}`,
    expected: ["2:11", "2:19"],
  },
  {
    name: "all columns on the line of the braces",
    cds: `define view entity test as select from source { key id, field1 }`,
    expected: ["1:57"],
  },
  {
    name: "column after the end of a multi line column",
    cds: `define view entity test as select from source {
  key id,
  case status
    when 'A' then 1
    else 2
  end as Status, field1
}`,
    expected: ["6:18"],
  },
  {
    name: "annotated column on the line of the previous column",
    cds: `define view entity test as select from source {
  key id, @EndUserText.label: 'Name'
  name
}`,
    expected: ["2:11"],
  },
  {
    name: "commas inside a column",
    cds: `define view entity test as select from source {
  key id,
  concat(field1, field2) as Both,
  @UI.lineItem: [{ position: 10, label: 'Name' }]
  name
}`,
    expected: [],
  },
  {
    name: "comment between the columns",
    cds: `define view entity test as select from source {
  key id, // the key
  /* field1, */ field2
}`,
    expected: [],
  },
  {
    name: "columns before FROM",
    cds: `@AbapCatalog.sqlViewName: 'ZTEST'
define view test as select key id, field1 from source`,
    expected: ["2:36"],
  },
  {
    name: "every branch of a union",
    cds: `define view entity test as select from source1 {
  key id, field1
}
union all select from source2 {
  key id, field1
}`,
    expected: ["2:11", "5:11"],
  },
  {
    name: "parenthesized selects",
    cds: `define view entity test as
( select from source1 { key id, field1 } )
except
( select from source2 { key id, field1 } )`,
    expected: ["2:33", "4:33"],
  },
  {
    name: "projection",
    cds: `define view entity test as projection on source {
  key id, field1,
  _Item : redirected to composition child other
}`,
    expected: ["2:11"],
  },
  {
    name: "extend view",
    cds: `extend view source with test {
  field1, field2
}`,
    expected: ["2:11"],
  },
  {
    name: "extend view, every branch starts over",
    cds: `extend view entity source with { field1 } union all { field2 }`,
    expected: [],
  },
  {
    name: "extend custom entity",
    cds: `extend custom entity source with {
  field1 : abap.int4; field2 : abap.int4;
}`,
    expected: ["2:23"],
  },
  {
    name: "hierarchy",
    cds: `define hierarchy test as parent child hierarchy (
  source source1
  child to parent association _Parent
  start where parent is initial
  siblings order by id
)
{
  key id, parent
}`,
    expected: ["8:11"],
  },
  {
    name: "custom entity",
    cds: `define custom entity test {
  key id : abap.char(10); field1 : abap.int4;
  field2 : abap.dec(10,2);
}`,
    expected: ["2:27"],
  },
  {
    name: "abstract entity",
    cds: `define abstract entity test {
  id : abap.char(10); @EndUserText.label: 'Name'
  field1 : abap.int4;
}`,
    expected: ["2:23"],
  },
  {
    name: "table entity",
    cds: `define table entity test {
  key id : abap.char(10); field1 : abap.int4;
  field2 : abap.int4;
}`,
    expected: ["2:27"],
  },
  {
    name: "table entity with select",
    cds: `define table entity test as select from source {
  key id, field1
}`,
    expected: ["2:11"],
  },
  {
    name: "external entity",
    cds: `define external entity test external name "TEST" {
  key id : abap.char(10); field1 : abap.int4 external name "FIELD1";
}`,
    expected: ["2:27"],
  },
  {
    name: "table function",
    cds: `define table function test
  with parameters p1 : abap.int4, p2 : abap.int4
  returns {
    key id : abap.char(10); field1 : abap.int4;
  }
  implemented by method zcl_test=>run`,
    expected: ["4:29"],
  },
];

describe("Rule: cds_max_one_column_per_line", () => {

  for (const test of tests) {
    it(test.name, async () => {
      expect(await findPositions(test.cds)).to.deep.equal(test.expected);
    });
  }

  it("parser error", async () => {
    const reg = new Registry().addFile(new MemoryFile("foobar.ddls.asddls", "define view entity test as {"));
    await reg.parseAsync();
    expect(new CDSMaxOneColumnPerLine().initialize(reg).run(reg.getFirstObject()!)).to.deep.equal([]);
  });

});
