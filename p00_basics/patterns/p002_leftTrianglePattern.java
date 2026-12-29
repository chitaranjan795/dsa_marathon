import java.util.Scanner;

public class p002_leftTrianglePattern {
   public p002_leftTrianglePattern() {
   }

   public static void main(String[] var0) {
      Scanner sc = new Scanner(System.in);
      System.out.println("Enter the dimension: ");
      int dimension = sc.nextInt();
      leftTriangle(dimension);
   }

   static void leftTriangle(int var0) {
      for (int i = 0; i < var0; ++i) {
         for (int j = 0; j <= i; ++j) {
            System.out.print(" * ");
         }
         System.out.println("");
      }

   }
}
