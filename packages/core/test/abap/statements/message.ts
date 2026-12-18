import {statementExpectFail, statementType, statementVersionOk, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src/version";

const tests = [
  "MESSAGE 'Saved' TYPE 'S'.",
  "MESSAGE 'Fill URL' TYPE 'S' DISPLAY LIKE 'E'.",
  "MESSAGE ID msgid TYPE msgty NUMBER msgno.",
  "MESSAGE ID msgid TYPE msgty NUMBER msgno WITH msgv1 msgv2 msgv3 msgv4 INTO lv_err.",
  "MESSAGE ID lr_return->id TYPE lr_return->type NUMBER lr_return->number INTO DATA(error_message) \n" +
    "WITH lr_return->message_v1 lr_return->message_v2 lr_return->message_v3 lr_return->message_v4.",
  "MESSAGE e800(zfoobar) INTO lv_message.",
  "message e059(0k) with 'error' raising fatal.",
  "message i420(foo#) with lv_var.",
  "MESSAGE i420(foo@) WITH foo bar.",
  "MESSAGE i420(foo@) WITH foo bar INTO loo.",
  "MESSAGE i420(foo@) WITH foo bar boo1 boo2 INTO loo.",
  "MESSAGE i420(foo/) WITH foo bar.",
  "MESSAGE i420(foo!) WITH foo bar.",
  "message id sy-msgid type 'I' number sy-msgno display like 'E' with sy-msgv1 sy-msgv2 sy-msgv3 sy-msgv4.",
  "message id sy-msgid type 'I' number sy-msgno display like 'E'.",
  "message id sy-msgid type 'I' number sy-msgno.",
  "MESSAGE w100(foo#) WITH ls_msg-msgv1.",
  "MESSAGE e001(a&) WITH lv_par1.",
  "MESSAGE e001(a>) RAISING exists.",
  "MESSAGE x001(>1) WITH 'foo'.",
  "MESSAGE e000(zz) INTO DATA(error1) WITH 'asdf' raising zsdf.",
  "MESSAGE e000(zz) INTO DATA(error2) raising zsdf WITH 'asdf'.",
  "MESSAGE e000(zz) RAISING zsdf INTO DATA(error3) WITH 'asdf'.",
  "MESSAGE e000(zz) WITH 'asdf' raising zsdf INTO DATA(error4).",
  "MESSAGE e000(zz) RAISING zsdf WITH 'asdf' into data(error5).",
  "MESSAGE 'sdf' TYPE 'E' RAISING cancel.",
  "MESSAGE A600 WITH 'Moo'.",
  "message E001(0A) with 'FATAL' raising FATAL_ERROR.",
  "MESSAGE e019 RAISING tree_not-allowed.",
  "MESSAGE ID '00' TYPE 'E' NUMBER '000'.",
  "MESSAGE e014(foo/bar) WITH TEXT-e03.", // yea, well, this should not give a syntax error, even tho the namespace is obviously wrong
  "MESSAGE e014(foo/bar/moo/boo) WITH TEXT-e03.",
  `message e100(c+).`,
  `message e100(c+) raising INCONSISTENT_INPUT.`,
  `MESSAGE s027(b~).`,
  `MESSAGE e014(r§).`,
  `MESSAGE 'first part of a long text ' & 'second part'(w01) TYPE 'W'.`,
  `MESSAGE 'first part'(w01) & ' second part' TYPE 'W'.`,
];

statementType(tests, "MESSAGE", Statements.Message);

const testsVersionOk = [
  {abap: `MESSAGE 'sdf' TYPE 'S'.`, rel: Release.v702},
  {abap: `MESSAGE e100(/foo/bar) WITH <fs>-sdf <fs>-sdf <fs>-sdf INTO l_message.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `MESSAGE e099(zcustom) RAISING input_not_valid.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `MESSAGE s443(zcustom) INTO l_message WITH lv_lines |sdfsdf|.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `MESSAGE ID l_return-id
  TYPE l_return-type
  NUMBER l_return-number
  WITH l_return-message_v1 l_return-message_v2 l_return-message_v3 l_return-message_v4
  INTO l_message.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionOk(testsVersionOk, "MESSAGE", Statements.Message);

const testsVersionFail = [
  {abap: `MESSAGE |sdf| TYPE 'S'.`, rel: Release.v702},
  {abap: `message e101(00) with io_cx_excel->if_message~get_text( ) into lv_dummy.`, rel: Release.v702},
  {abap: `MESSAGE ID get_msg_id( ) TYPE 'E' NUMBER '004'.`, rel: Release.Newest},
  {abap: `MESSAGE s000(oo) WITH mv_text rv_result.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `MESSAGE ix_exception TYPE 'S' DISPLAY LIKE 'E'.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `MESSAGE 'Commit was successful' TYPE 'S'.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `MESSAGE lv_text TYPE 'S'.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `MESSAGE s000(oo) WITH mv_text rv_result.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(testsVersionFail, "MESSAGE");

const keyUserFail = [
  {abap: `MESSAGE e001(foo) RAISING bar.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionFail(keyUserFail, "MESSAGE RAISING KeyUser restrictions");

// text symbol on a part of a literal concatenation
statementExpectFail([
  `MESSAGE 'first part ' & 'second part'(w01 TYPE 'W'.`,
], "MESSAGE");

// classic function modules can have exceptions named by a number
statementType([
  "MESSAGE e001(zz) RAISING 01.",
], "MESSAGE, numeric exception name", Statements.Message);

// an operand in parentheses without blanks, parsed as Dynamic
statementType([
  "MESSAGE e372(k9) WITH (lv_filename) '128'.",
  "MESSAGE e372(k9) WITH lv_filename (lv_filename).",
  "MESSAGE e372(k9) WITH (lv_a) (lv_b) (lv_c) (lv_d).",
  "MESSAGE e372(k9) WITH (ls_struc-field) lv_b INTO lv_msg.",
  "MESSAGE e372(k9) WITH (lv_filename) RAISING error.",
  "MESSAGE e372(k9) WITH (lv_filename) DISPLAY LIKE 'I'.",
  "MESSAGE e372(k9) INTO lv_msg WITH (lv_filename).",
  "MESSAGE ID lv_id TYPE lv_type NUMBER lv_number WITH (lv_filename) '128' INTO lv_msg.",
  "MESSAGE ID 'K9' TYPE 'E' NUMBER 372 WITH lv_a (lv_b) RAISING error.",
], "MESSAGE, WITH operand in parentheses", Statements.Message);

statementExpectFail([
  "MESSAGE (lv_text) TYPE 'E'.",
  "MESSAGE e372(k9) WITH (lv_a) (lv_b) (lv_c) (lv_d) (lv_e).",
  "MESSAGE e372(k9) WITH (lv_a '128'.",
], "MESSAGE, WITH operand in parentheses");

statementVersionFail([
  {abap: "MESSAGE e372(k9) WITH (lv_filename) INTO lv_msg.", rel: Release.Newest, langVer: LanguageVersion.Cloud},
], "MESSAGE, WITH operand in parentheses");
