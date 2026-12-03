import java.util.Set;
import javax.annotation.processing.AbstractProcessor;
import javax.annotation.processing.RoundEnvironment;
import javax.annotation.processing.SupportedAnnotationTypes;
import javax.lang.model.SourceVersion;
import javax.lang.model.element.TypeElement;
import javax.tools.Diagnostic;

/** Prints one NOTE when javac runs it; found through META-INF/services on the class path. */
@SupportedAnnotationTypes("*")
public class LabProcessor extends AbstractProcessor {
  @Override public SourceVersion getSupportedSourceVersion() { return SourceVersion.latestSupported(); }

  @Override public boolean process(Set<? extends TypeElement> annotations, RoundEnvironment round) {
    if (!round.processingOver()) processingEnv.getMessager().printMessage(Diagnostic.Kind.NOTE, "LabProcessor ran");
    return false;
  }
}
