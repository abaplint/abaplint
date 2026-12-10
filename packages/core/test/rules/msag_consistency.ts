import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {MSAGConsistency} from "../../src/rules";
import {expect} from "chai";
import {Issue} from "../../src/issue";

async function run(file: MemoryFile): Promise<Issue[]> {
  const reg = new Registry();
  reg.addFile(file);
  await reg.parseAsync();
  return new MSAGConsistency().initialize(reg).run(reg.getFirstObject()!);
}

describe("Message rule", () => {
  it("accepts repeated numbered placeholders", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit><asx:abap xmlns:asx="http://www.sap.com/abapxml"><asx:values>
<T100A><ARBGB>ZMSAG</ARBGB><MASTERLANG>E</MASTERLANG><STEXT>test</STEXT></T100A>
<T100><T100><SPRSL>E</SPRSL><ARBGB>ZMSAG</ARBGB><MSGNR>001</MSGNR>
<TEXT>&amp;1 &amp;2 &amp;1 &amp;1 &amp;2</TEXT></T100></T100>
</asx:values></asx:abap></abapGit>`;
    expect((await run(new MemoryFile("zmsag.msag.xml", xml))).length).to.equal(0);
    const missing = xml.replace("&amp;1 &amp;2 &amp;1 &amp;1 &amp;2", "&amp;1 &amp;3");
    const issues = await run(new MemoryFile("zmsag.msag.xml", missing));
    expect(issues[0]?.getMessage()).to.include("Expected placeholder &2");
  });

  it("Empty Message class", async () => {
    const xml =
`<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZAGTEST_EMPTY</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>empty message class</STEXT>
   </T100A>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const issues = await run(new MemoryFile("zagtest_empty.msag.xml", xml));
    expect(issues.length).to.equal(0);
  });

  it("Parser error", async () => {
    const xml = `sdfsdfsd`;

    const issues = await run(new MemoryFile("zagtest_empty.msag.xml", xml));
    expect(issues.length).to.equal(1);
  });

  it("no number", async () => {
    const xml =
`<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZAGTEST_EMPTY</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>empty message class</STEXT>
   </T100A>
   <T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZAGTEST_EMPTY</ARBGB>
     <TEXT>hello world</TEXT>
    </T100>
   </T100>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const issues = await run(new MemoryFile("zagtest_empty.msag.xml", xml));
    expect(issues.length).to.equal(1);
  });

  it("no duplicate numbers", async () => {
    const xml =
`<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZAGTEST_EMPTY</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>empty message class</STEXT>
   </T100A>
   <T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZAGTEST_EMPTY</ARBGB>
     <MSGNR>002</MSGNR>
     <TEXT>hello world</TEXT>
    </T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZAGTEST_EMPTY</ARBGB>
     <MSGNR>002</MSGNR>
     <TEXT>hello world</TEXT>
    </T100>
   </T100>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const issues = await run(new MemoryFile("zagtest_empty.msag.xml", xml));
    expect(issues.length).to.equal(1);
  });

  it("top ARBGB doesnt match filename", async () => {
    const xml =
`<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>FOOBARFOO</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>empty message class</STEXT>
   </T100A>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const issues = await run(new MemoryFile("zagtest_empty.msag.xml", xml));
    expect(issues.length).to.equal(1);
  });

  it("message text too long", async () => {
    const xml =
`<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZAGTEST_EMPTY</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>empty message class</STEXT>
   </T100A>
   <T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZAGTEST_EMPTY</ARBGB>
     <MSGNR>001</MSGNR>
     <TEXT>this message text is way too long and exceeds the maximum allowed length of 73 characters</TEXT>
    </T100>
   </T100>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const issues = await run(new MemoryFile("zagtest_empty.msag.xml", xml));
    expect(issues.length).to.equal(1);
  });

  it("message ARBGB not matching", async () => {
    const xml =
`<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZAGTEST_EMPTY</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>empty message class</STEXT>
   </T100A>
   <T100>
    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZAG_UNIT_TEST</ARBGB>
     <MSGNR>001</MSGNR>
     <TEXT>hello world</TEXT>
    </T100>
   </T100>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const issues = await run(new MemoryFile("zagtest_empty.msag.xml", xml));
    expect(issues.length).to.equal(1);
  });

});

describe("Message rule, message order", () => {
  const msag = (numbers: string[]) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_MSAG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <T100A>
    <ARBGB>ZMSAG</ARBGB>
    <MASTERLANG>E</MASTERLANG>
    <STEXT>Message class</STEXT>
   </T100A>
   <T100>
${numbers.map(n => `    <T100>
     <SPRSL>E</SPRSL>
     <ARBGB>ZMSAG</ARBGB>
     <MSGNR>${n}</MSGNR>
     <TEXT>Message ${n}</TEXT>
    </T100>`).join("\n")}
   </T100>
  </asx:values>
 </asx:abap>
</abapGit>`;

  it("messages sorted by number, no issue", async () => {
    const issues = await run(new MemoryFile("zmsag.msag.xml", msag(["001", "002", "010"])));
    expect(issues.length).to.equal(0);
  });

  it("sorted with gaps, no issue", async () => {
    const issues = await run(new MemoryFile("zmsag.msag.xml", msag(["001", "005", "100"])));
    expect(issues.length).to.equal(0);
  });

  it("messages not sorted by number", async () => {
    const issues = await run(new MemoryFile("zmsag.msag.xml", msag(["001", "003", "002"])));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("sorted");
  });

  it("one issue per message that breaks the order", async () => {
    const issues = await run(new MemoryFile("zmsag.msag.xml", msag(["003", "002", "001"])));
    expect(issues.length).to.equal(2);
  });
});
