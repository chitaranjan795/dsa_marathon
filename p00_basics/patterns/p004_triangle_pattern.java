public class p004_triangle_pattern {
    public static void main(String[] args) {
        int num = 5;
        pattern(num);
    }

    static void pattern(int num) {
        for (int i = 0; i < num; i++) {
            // space
            for (int j = 0; j < num - i - 1; j++) {
                System.out.print(" ");
            }
            // star
            for (int j = 0; j < 2 * i + 1; j++) {
                System.out.print("*");
            }
            // space
            for (int j = 0; j < num - i - 1; j++) {
                System.out.print(" ");
            }
            System.out.println();
        }
    }
}
