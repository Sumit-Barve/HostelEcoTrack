import { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Cleaning, useStore } from '@/store/useStore';
import { Colors } from '@/lib/theme';
import { toast } from '@/lib/toast';
import { Button } from './Button';
import { Input } from './Input';
import { DevSheet } from './DevSheet';

export function CleaningReview({ request }: { request: Cleaning }) {
  const { user, busy, giveFeedback, resolveCleaning } = useStore();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');

  const { feedback, status, _id } = request;
  if (status === 'Review Needed' && user?.role === 'Hosteller')
    return (
      <>
        <Button size="sm" onPress={() => setOpen(true)}>
          <Text style={{ color: 'white' }}>☆ Give Feedback</Text>
        </Button>
        <DevSheet visible={open} onClose={() => setOpen(false)}>
          <View
            style={{
              padding: 24,
              paddingBottom: 46,
              gap: 16,
              backgroundColor: Colors.surface,
              borderRadius: 24,
            }}
          >
            <Text style={{ color: 'white', fontSize: 20 }}>
              Rate cleaning for Room {request.roomNumber}
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <TouchableOpacity
                  key={n}
                  accessibilityRole="radio"
                  accessibilityLabel={n + ' stars'}
                  accessibilityState={{ checked: rating === n }}
                  onPress={() => setRating(n)}
                  style={{ padding: 6 }}
                >
                  <Text style={{ color: Colors.accent, fontSize: 30 }}>
                    {n <= rating ? '★' : '☆'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Input
              label="Comment (optional)"
              placeholder="How was the cleaning?"
              maxLength={500}
              value={comment}
              onChangeText={setComment}
            />
            <Button
              disabled={!rating || busy}
              onPress={async () => {
                const result = await giveFeedback(_id, rating, comment);
                if (!result.success) return toast.error(result.error);
                setOpen(false);
                toast.success('Feedback sent to the warden.');
              }}
            >
              <Text style={{ color: 'white' }}>Submit Feedback</Text>
            </Button>
            <Button variant="ghost" onPress={() => setOpen(false)}>
              <Text style={{ color: 'white' }}>Cancel</Text>
            </Button>
          </View>
        </DevSheet>
      </>
    );
  if (!feedback) return null;
  return (
    <>
      <View style={{ padding: 12, borderRadius: 14, gap: 6, backgroundColor: Colors.background }}>
        <Text style={{ color: Colors.textSecondary }}>
          <Text style={{ color: Colors.accent }}>
            {'★'.repeat(feedback.rating)}
            {'☆'.repeat(5 - feedback.rating)}
          </Text>{' '}
          STUDENT FEEDBACK
        </Text>
        <Text style={{ color: Colors.textSecondary, fontStyle: 'italic' }}>
          {feedback.comment || 'No comments left.'}
        </Text>
      </View>
      {user?.role === 'Warden' && status === 'Feedback Provided' && (
        <Button
          disabled={busy}
          onPress={async () => {
            const result = await resolveCleaning(_id);
            if (!result.success) return toast.error(result.error);
            toast.success('Room ' + request.roomNumber + ' verified and resolved.');
          }}
        >
          <Text style={{ color: 'white' }}>Verify &amp; Resolve</Text>
        </Button>
      )}
    </>
  );
}
