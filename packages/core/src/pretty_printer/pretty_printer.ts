import {Unknown, MacroContent, MacroCall, Comment} from "../abap/2_statements/statements/_statement";
import {FixCase} from "./fix_keyword_case";
import {Indent as Indent} from "./indent";
import {IIndentationOptions} from "./indentation_options";
import {IConfiguration} from "../_config";
import {VirtualPosition} from "../virtual_position";
import {ABAPFile} from "../abap/abap_file";
import {Indentation, IndentationConf} from "../rules/indentation";

export class PrettyPrinter {
  private result: string;
  private readonly file: ABAPFile;
  private readonly options: IIndentationOptions;
  private readonly config: IConfiguration;

  public constructor(file: ABAPFile, config: IConfiguration) {
    this.result = file.getRaw();
    this.file = file;
    this.config = config;

    const indentationConf: IndentationConf = config.readByRule(new Indentation().getMetadata().key);

    this.options = {
      alignTryCatch: indentationConf?.alignTryCatch,
      globalClassSkipFirst: indentationConf?.globalClassSkipFirst,
      indentComments: indentationConf?.indentComments,
    };
  }

  public run(): string {
    // one for the whole file, it splits the contents into lines
    const fixCase = new FixCase(this.result, this.config);
    const statements = this.file.getStatements();
    for (const statement of statements) {
      if (statement.get() instanceof Unknown
        || statement.get() instanceof MacroContent
        || statement.get() instanceof MacroCall
        || statement.getFirstToken().getStart() instanceof VirtualPosition
        || statement.get() instanceof Comment) {
        continue;
      }

      // note that no positions are changed when case is changed
      fixCase.execute(statement);
    }
    this.result = fixCase.getResult();

    const indentation = new Indent(this.options);
    this.result = indentation.execute(this.file, this.result);

    return this.result;
  }

}