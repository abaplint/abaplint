import {expect} from "chai";
import {CheckDDIC} from "../../src/rules/check_ddic";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {fullErrorNamespace} from "./_utils";
import {Config} from "../../src/config";
import {Version} from "../../src/version";

describe("Rule: no_unknown_ddic", () => {

  it("AFF DTEL example, domain", async () => {
    const json = `{
  "formatVersion": "1",
  "header": {
    "description": "Example data element",
    "originalLanguage": "en"
  },
  "dataTypeInformation": {
    "category": "domain",
    "typeName": "Z_AFF_EXAMPLE_DOMA"
  },
  "fieldLabels": {
    "short": "Example",
    "shortLength": 10,
    "medium": "Example field",
    "mediumLength": 13,
    "long": "Example data element field",
    "longLength": 26,
    "heading": "Example data element",
    "headingLength": 20
  },
  "additionalProperties": {
    "searchHelp": {
      "name": "ZAS_AFF_EXAMPLE_SH",
      "parameter": "LAND1"
    },
    "bidirectionalOptions": {
      "basicDirection": "rightToLeft"
    },
    "parameterId": "LND",
    "defaultComponentName": "LAND1"
  }
}`;
    const reg = new Registry().addFile(new MemoryFile("z_aff_example_domain.dtel.json", json));
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("Z_AFF_EXAMPLE_DOMA, lookupDomain");
  });

  it("AFF DTEL example, domain, AFF DOMA exists", async () => {
    const dtel = `{
  "formatVersion": "1",
  "header": {
    "description": "Domain-based data element",
    "originalLanguage": "en"
  },
  "dataTypeInformation": {
    "category": "domain",
    "typeName": "ZDTEL_EXAMPLE_BASE"
  },
  "fieldLabels": {
    "short": "Domain",
    "shortLength": 10,
    "medium": "Domain value",
    "mediumLength": 15,
    "long": "Domain-based example value",
    "longLength": 30,
    "heading": "Domain Value",
    "headingLength": 15
  }
}`;
    const doma = `{
  "formatVersion": "1",
  "header": {
    "description": "Example domain",
    "originalLanguage": "en"
  },
  "format": {
    "dataType": "CHAR",
    "length": 10
  },
  "outputCharacteristics": {
    "length": 10
  }
}`;
    const reg = new Registry()
      .addFile(new MemoryFile("zdtel_example.dtel.json", dtel))
      .addFile(new MemoryFile("zdtel_example_base.doma.json", doma));
    await reg.parseAsync();

    const issues: string[] = [];
    const rule = new CheckDDIC().initialize(reg);
    for (const obj of reg.getObjects()) {
      issues.push(...rule.run(obj).map(i => i.getMessage()));
    }
    expect(issues).to.deep.equal([]);
  });

  it("AFF DTEL example, predefined type", async () => {
    const json = `{
  "formatVersion": "1",
  "header": {
    "description": "Example data element",
    "originalLanguage": "en"
  },
  "dataTypeInformation": {
    "category": "predefinedType",
    "predefinedType": {
      "dataType": "CHAR",
      "length": 3
    }
  },
  "fieldLabels": {
    "short": "Example",
    "shortLength": 10,
    "medium": "Example field",
    "mediumLength": 13,
    "long": "Example data element field",
    "longLength": 26,
    "heading": "Example data element",
    "headingLength": 20
  },
  "additionalProperties": {
    "searchHelp": {
      "name": "ZAS_AFF_EXAMPLE_SH",
      "parameter": "LAND1"
    },
    "bidirectionalOptions": {
      "basicDirection": "rightToLeft"
    },
    "parameterId": "LND",
    "defaultComponentName": "LAND1"
  }
}`;
    const reg = new Registry().addFile(new MemoryFile("z_aff_example_predefined_type.dtel.json", json));
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(0);
  });

  it("ok, resolved, dtel", async () => {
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
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry().addFile(new MemoryFile("zddic.dtel.xml", xml));
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(0);
  });

  it("error", async () => {
    const xml = "sdf";
    const reg = new Registry().addFile(new MemoryFile("zddic.dtel.xml", xml));
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
  });

  it("error, DOMNAME unexpectedly empty", async () => {
    const xml = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDDIC</ROLLNAME>
    <DOMNAME></DOMNAME>
    <REFKIND>D</REFKIND>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry().addFile(new MemoryFile("zddic.dtel.xml", xml));
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("DOMNAME unexpectely empty");
  });

  it("TABL with REF TO DATA", async () => {
    const xml = `
  <?xml version="1.0" encoding="utf-8"?>
  <abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
   <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
    <asx:values>
     <DD02V>
      <TABNAME>ZREF</TABNAME>
      <DDLANGUAGE>E</DDLANGUAGE>
      <TABCLASS>INTTAB</TABCLASS>
      <DDTEXT>ref to data</DDTEXT>
      <EXCLASS>1</EXCLASS>
     </DD02V>
     <DD03P_TABLE>
      <DD03P>
       <FIELDNAME>REF</FIELDNAME>
       <ROLLNAME>DATA</ROLLNAME>
       <ADMINFIELD>0</ADMINFIELD>
       <DATATYPE>REF</DATATYPE>
       <MASK>  REF RD</MASK>
       <COMPTYPE>R</COMPTYPE>
       <REFTYPE>D</REFTYPE>
      </DD03P>
     </DD03P_TABLE>
    </asx:values>
   </asx:abap>
  </abapGit>`;
    const reg = new Registry().addFile(new MemoryFile("zref.tabl.xml", xml));
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("DTEL with REF TO intf", async () => {
    const xml = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZINTF_REF</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DOMNAME>ZIF_ABAPGIT_AUTH</DOMNAME>
    <HEADLEN>55</HEADLEN>
    <SCRLEN1>10</SCRLEN1>
    <SCRLEN2>20</SCRLEN2>
    <SCRLEN3>40</SCRLEN3>
    <DDTEXT>sdfsd</DDTEXT>
    <REPTEXT>sdfsd</REPTEXT>
    <SCRTEXT_S>sdfsd</SCRTEXT_S>
    <SCRTEXT_M>sdfsd</SCRTEXT_M>
    <SCRTEXT_L>sdfsd</SCRTEXT_L>
    <DTELMASTER>E</DTELMASTER>
    <DATATYPE>REF</DATATYPE>
    <REFKIND>R</REFKIND>
    <REFTYPE>I</REFTYPE>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const intf = `INTERFACE zif_abapgit_auth PUBLIC.
ENDINTERFACE.`;
    const reg = new Registry().addFile(new MemoryFile("zint_ref.dtel.xml", xml));
    reg.addFile(new MemoryFile("zif_abapgit_auth.intf.abap", intf));
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("AUTH, error expected", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_AUTH" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AUTHX>
    <FIELDNAME>YFOO</FIELDNAME>
    <ROLLNAME>YFOO</ROLLNAME>
   </AUTHX>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry().addFile(new MemoryFile("yfoo.auth.xml", xml));
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues[0]?.getMessage()).to.not.equal(undefined);
  });

  it("TABL, error expected", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZFOOBAR2</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <DDTEXT>test</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>SDF</FIELDNAME>
     <ROLLNAME>ZACTIVE</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <VALEXI>X</VALEXI>
     <SHLPORIGIN>F</SHLPORIGIN>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar2.tabl.xml", xml));
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues[0]?.getMessage()).to.not.equal(undefined);
  });

  it("TABL, error expected, full error namespace", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZFOOBAR2</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <DDTEXT>test</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>SDF</FIELDNAME>
     <ROLLNAME>ACTIVE</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <VALEXI>X</VALEXI>
     <SHLPORIGIN>F</SHLPORIGIN>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar2.tabl.xml", xml));
    reg.setConfig(fullErrorNamespace());
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues[0]?.getMessage()).to.not.equal(undefined);
  });

  it("TTYP, ROWTYPE I without ROWKIND, error expected, full error namespace", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TTYP" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD40V>
    <TYPENAME>ZGG_LVC_T_FIDX</TYPENAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <ROWTYPE>I</ROWTYPE>
    <ROWKIND></ROWKIND>
    <DATATYPE>INT4</DATATYPE>
    <LENG>000004</LENG>
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
    <DDTEXT>Filtered Indexes</DDTEXT>
   </DD40V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const reg = new Registry().addFile(new MemoryFile("zgg_lvc_t_fidx.ttyp.xml", xml));
    reg.setConfig(fullErrorNamespace());
    await reg.parseAsync();

    const issues = new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
  });

});

describe("Rule: check_ddic, UTCLONG and INT8 before their release", () => {
  const dtel = (datatype: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZUTCL</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>${datatype}</DATATYPE>
    <LENG>000027</LENG>
    <OUTPUTLEN>000030</OUTPUTLEN>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;

  const doma = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>ZUTCL</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>UTCL</DATATYPE>
    <LENG>000027</LENG>
    <OUTPUTLEN>000030</OUTPUTLEN>
   </DD01V>
  </asx:values>
 </asx:abap>
</abapGit>`;

  const tabl = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>KEYF</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>
    <DD03P>
     <FIELDNAME>TS</FIELDNAME>
     <DATATYPE>UTCL</DATATYPE>
     <LENG>000027</LENG>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;

  const run = (filename: string, xml: string, version: Version) => {
    const reg = new Registry(Config.getDefault(version)).addFile(new MemoryFile(filename, xml)).parse();
    return new CheckDDIC().initialize(reg).run(reg.getFirstObject()!);
  };

  it("DTEL UTCL, error in 750", () => {
    const issues = run("zutcl.dtel.xml", dtel("UTCL"), Version.v750);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("UTCL requires 7.54");
  });

  it("DTEL UTCLONG, error in 753", () => {
    const issues = run("zutcl.dtel.xml", dtel("UTCLONG"), Version.v753);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("UTCLONG requires 7.54");
  });

  it("DTEL UTCL, ok in 754", () => {
    expect(run("zutcl.dtel.xml", dtel("UTCL"), Version.v754).length).to.equal(0);
  });

  it("DTEL UTCL, ok in open-abap", () => {
    expect(run("zutcl.dtel.xml", dtel("UTCL"), Version.OpenABAP).length).to.equal(0);
  });

  it("DTEL UTCL, ok in Cloud", () => {
    expect(run("zutcl.dtel.xml", dtel("UTCL"), Version.Cloud).length).to.equal(0);
  });

  it("DTEL INT8, error in 740sp08", () => {
    const issues = run("zutcl.dtel.xml", dtel("INT8"), Version.v740sp08);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("INT8 requires 7.50");
  });

  it("DTEL INT8, ok in 750", () => {
    expect(run("zutcl.dtel.xml", dtel("INT8"), Version.v750).length).to.equal(0);
  });

  it("DTEL INT8, ok in open-abap", () => {
    expect(run("zutcl.dtel.xml", dtel("INT8"), Version.OpenABAP).length).to.equal(0);
  });

  it("DOMA UTCL, error in 750", () => {
    const issues = run("zutcl.doma.xml", doma, Version.v750);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("UTCL requires 7.54");
  });

  it("TABL field UTCL, error in 750", () => {
    const issues = run("ztab.tabl.xml", tabl, Version.v750);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("UTCL requires 7.54");
  });

  it("TABL field UTCL, ok in 754", () => {
    expect(run("ztab.tabl.xml", tabl, Version.v754).length).to.equal(0);
  });

  describe("TABL, incomplete field", () => {
    function run(field: string): string[] {
      const tabl = new MemoryFile("ztab.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <DDTEXT>test</DDTEXT>
   </DD02V>
   <DD03P_TABLE>
    <DD03P><FIELDNAME>OK</FIELDNAME><DATATYPE>CHAR</DATATYPE><LENG>000010</LENG></DD03P>
    <DD03P><FIELDNAME>BAD</FIELDNAME>${field}</DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`);
      // the other objects are still checked
      const prog = new MemoryFile("zfoo.prog.abap", "REPORT zfoo.\nDATA foo TYPE ztab-ok.\nfoo = bar.");
      const reg = new Registry().addFiles([tabl, prog]).parse();
      return reg.findIssues().filter(i => ["check_ddic", "check_syntax", "generic_error"].includes(i.getKey())).map(i => i.getMessage());
    }

    it("no DATATYPE", () => {
      const issues = run("");
      expect(issues.length).to.equal(2);
      expect(issues.join()).to.include("DATATYPE undefined, BAD").and.to.include(`"bar" not found`);
    });

    it("reference without ROLLNAME", () => {
      const issues = run("<COMPTYPE>R</COMPTYPE><DATATYPE>REF</DATATYPE>");
      expect(issues.length).to.equal(2);
      expect(issues.join()).to.include("ROLLNAME undefined, BAD").and.to.include(`"bar" not found`);
    });

    it("complete", () => {
      const issues = run("<DATATYPE>CHAR</DATATYPE><LENG>000010</LENG>");
      expect(issues.length).to.equal(1);
      expect(issues.join()).to.include(`"bar" not found`);
    });
  });

});
