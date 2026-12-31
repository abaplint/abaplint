import {IStatement} from "./_statement";
import {verNotLang, str, seq, altPrio, optPrio, alt, opt, per, regex as reg, tok} from "../combi";
import {ParenLeft, WParenLeft, ParenRightW, ParenRight, WPlus} from "../../1_lexer/tokens";
import {Integer, Source, Field, Modif, InlineField, TextElement, BlockName, FieldSub, UserCommand} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class SelectionScreen implements IStatement {

  public getMatcher(): IStatementRunnable {
    const text = altPrio(TextElement, InlineField);

    const beginBlock = seq("BEGIN OF BLOCK",
                           BlockName,
                           optPrio("WITH FRAME"),
                           optPrio(seq("TITLE", text)),
                           optPrio("NO INTERVALS"));
    const endBlock = seq("END OF BLOCK", BlockName);

    const nesting = seq("NESTING LEVEL", Source);

    const scrOptions = per(seq("AS", alt("WINDOW", "SUBSCREEN")),
                           seq("TITLE", text),
                           "NO INTERVALS",
                           nesting);

    const beginScreen = seq("BEGIN OF SCREEN",
                            Integer,
                            opt(scrOptions));

    const endScreen = seq("END OF SCREEN", Integer);

    const beginLine = str("BEGIN OF LINE");
    const endLine = str("END OF LINE");

    const modif = seq("MODIF ID", Modif);

    const visible = seq("VISIBLE LENGTH", reg(/^\d+$/));

    const ldbId = seq("ID", reg(/^\w+$/));
    const ldb = seq("FOR FIELD", FieldSub, optPrio(ldbId));

    const commentOpt = per(ldb, modif, visible);

    const position = seq(opt(reg(/^\/?[\d\w]+$/)),
                         altPrio(tok(ParenLeft), tok(WParenLeft)),
                         Integer,
                         altPrio(tok(ParenRightW), tok(ParenRight)));

    // COMMENT also allows a position relative to the previous element, eg. "+3(30)"
    const commentPosition = seq(opt(altPrio(seq(tok(WPlus), reg(/^\d+$/)), reg(/^\/?[\d\w]+$/))),
                                altPrio(tok(ParenLeft), tok(WParenLeft)),
                                Integer,
                                altPrio(tok(ParenRightW), tok(ParenRight)));

    const comment = seq("COMMENT",
                        commentPosition,
                        opt(text),
                        opt(commentOpt));

    const command = seq("USER-COMMAND", UserCommand);

    const push = seq("PUSHBUTTON",
                     position,
                     text,
                     command,
                     opt(modif),
                     opt(visible));

    const prog = seq("PROGRAM", Field);
    const def = seq("DEFAULT", opt(prog), "SCREEN", Integer);

    const tab = seq("TAB",
                    tok(WParenLeft),
                    Integer,
                    tok(ParenRightW),
                    text,
                    command,
                    opt(def),
                    opt(modif));

    const func = seq("FUNCTION KEY", Integer);

    const skip = seq("SKIP", opt(Integer));

    const posSymbols = altPrio("POS_LOW", "POS_HIGH");

    // number between 1 and 83
    const posIntegers = reg(/^(0?[1-9]|[1234567][0-9]|8[0-3])$/);

    const pos = seq("POSITION",
                    altPrio(posIntegers, posSymbols),
                    opt(seq("FOR TABLE", Field)));

    const tabbed = seq("BEGIN OF TABBED BLOCK",
                       BlockName,
                       "FOR",
                       Integer,
                       "LINES",
                       optPrio("NO INTERVALS"));

    const uline = seq("ULINE", opt(position), opt(modif));

    // INCLUDE refers to elements of another selection screen, the names are not declared here
    const includeText = altPrio(TextElement, Field);
    const includeParam = seq("PARAMETERS", Field,
                             opt(per("OBLIGATORY", modif, ldbId)));
    const includeSelectOptions = seq("SELECT-OPTIONS", Field,
                                     opt(per("OBLIGATORY", "NO INTERVALS", "NO-EXTENSION", modif, ldbId)));
    const includeComment = seq("COMMENT", position, includeText,
                               opt(per(seq("FOR FIELD", FieldSub), modif, ldbId)));
    const includePush = seq("PUSHBUTTON", position, includeText,
                            opt(per(command, modif, ldbId)));
    const includeBlocks = seq("BLOCKS", BlockName, optPrio(ldbId));
    const include = seq("INCLUDE", altPrio(includeParam, includeSelectOptions, includeComment, includePush, includeBlocks));

    const exclude = seq("EXCLUDE", alt("IDS", "PARAMETERS"), reg(/^\w+$/));

    const beginVersion = seq("BEGIN OF VERSION", reg(/^\w+$/), TextElement);
    const endVersion = seq("END OF VERSION", reg(/^\w+$/));

    const ret = seq("SELECTION-SCREEN",
                    altPrio(comment,
                            func,
                            skip,
                            pos,
                            include,
                            push,
                            tab,
                            uline,
                            beginBlock,
                            tabbed,
                            endBlock,
                            beginLine,
                            endLine,
                            beginScreen,
                            endScreen,
                            exclude,
                            beginVersion,
                            endVersion,
                            def));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
